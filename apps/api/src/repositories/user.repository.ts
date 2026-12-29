import { Db } from 'mongodb';
import {
  EmailSchema,
  PhoneNumberSchema,
  User,
  UserAddress,
  UserIdSchema,
  UserSchema,
  UserStatus,
  UserStatusSchema,
  UserWithPasswordHash,
  UserWithPasswordHashSchema,
  z,
} from '@snapprint/contracts';
import { normalizeOptionalString } from './platform-admin.repository.js';

export const USERS_COLLECTION = 'users';

export interface UserDocument {
  id: string;
  email: string;
  name: string;
  passwordHash?: string | null;
  phone?: string | null;
  address?: UserAddress | null;
  status: UserStatus;
  termsAcceptedVersion?: string | null;
  termsAcceptedAt?: Date | null;
  privacyPolicyAcceptedVersion?: string | null;
  privacyPolicyAcceptedAt?: Date | null;
  deletedAt?: Date | null;
  deletedBy?: string | null;
  deletionReason?: string | null;
  createdAt: Date;
  updatedAt: Date;
  failedLoginAttempts?: number;
  lockoutUntil?: Date | null;
}

export const CreateUserInputSchema = z.object({
  id: UserIdSchema,
  email: EmailSchema,
  name: z.string().trim().min(1).max(120),
  passwordHash: z.string().min(1).nullable().optional(),
  phone: PhoneNumberSchema.nullable().optional(),
  termsAcceptedVersion: z.string().trim().min(1).max(32).nullable().optional(),
  termsAcceptedAt: z.string().datetime().nullable().optional(),
  privacyPolicyAcceptedVersion: z.string().trim().min(1).max(32).nullable().optional(),
  privacyPolicyAcceptedAt: z.string().datetime().nullable().optional(),
  status: UserStatusSchema.optional().default('active'),
});

export type CreateUserInput = z.input<typeof CreateUserInputSchema>;

function toIso(d?: Date | string | null): string | undefined {
  if (!d) return undefined;
  return d instanceof Date ? d.toISOString() : new Date(d).toISOString();
}

export function mapUserAddress(raw?: UserAddress | null): UserAddress | undefined {
  if (!raw) return undefined;
  const addressLine2 = normalizeOptionalString(raw.addressLine2);
  return {
    addressLine1: raw.addressLine1,
    ...(addressLine2 !== undefined ? { addressLine2 } : {}),
    city: raw.city,
    state: raw.state,
    pincode: raw.pincode,
    country: raw.country,
  };
}

function mapUserFields(doc: UserDocument) {
  return {
    id: doc.id,
    email: doc.email,
    name: doc.name,
    phone: normalizeOptionalString(doc.phone),
    address: mapUserAddress(doc.address),
    status: doc.status,
    termsAcceptedVersion: normalizeOptionalString(doc.termsAcceptedVersion),
    termsAcceptedAt: toIso(doc.termsAcceptedAt),
    privacyPolicyAcceptedVersion: normalizeOptionalString(doc.privacyPolicyAcceptedVersion),
    privacyPolicyAcceptedAt: toIso(doc.privacyPolicyAcceptedAt),
    deletedAt: toIso(doc.deletedAt),
    deletedBy: normalizeOptionalString(doc.deletedBy),
    deletionReason: normalizeOptionalString(doc.deletionReason),
    createdAt: toIso(doc.createdAt)!,
    updatedAt: toIso(doc.updatedAt)!,
  };
}

/**
 * Projects a raw MongoDB UserDocument into a safe public User DTO.
 */
export function toPublicUser(doc: UserDocument): User {
  return UserSchema.parse(mapUserFields(doc));
}

/**
 * Maps a MongoDB UserDocument into an internal UserWithPasswordHash for authentication.
 */
export function toUserWithPasswordHash(doc: UserDocument): UserWithPasswordHash {
  return UserWithPasswordHashSchema.parse({
    ...mapUserFields(doc),
    passwordHash: doc.passwordHash ?? null,
  });
}

/**
 * Persists a new operator user in MongoDB with native BSON Date timestamps.
 */
export async function createUser(db: Db, input: CreateUserInput): Promise<User> {
  const validated = CreateUserInputSchema.parse(input);
  const now = new Date();

  const doc: UserDocument = {
    id: validated.id,
    email: validated.email,
    name: validated.name,
    passwordHash: validated.passwordHash ?? null,
    ...(validated.phone ? { phone: validated.phone } : {}),
    status: validated.status,
    ...(validated.termsAcceptedVersion
      ? { termsAcceptedVersion: validated.termsAcceptedVersion }
      : {}),
    ...(validated.termsAcceptedAt ? { termsAcceptedAt: new Date(validated.termsAcceptedAt) } : {}),
    ...(validated.privacyPolicyAcceptedVersion
      ? { privacyPolicyAcceptedVersion: validated.privacyPolicyAcceptedVersion }
      : {}),
    ...(validated.privacyPolicyAcceptedAt
      ? { privacyPolicyAcceptedAt: new Date(validated.privacyPolicyAcceptedAt) }
      : {}),
    createdAt: now,
    updatedAt: now,
    failedLoginAttempts: 0,
    lockoutUntil: null,
  };

  try {
    await db.collection<UserDocument>(USERS_COLLECTION).insertOne(doc);
  } catch (error: unknown) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code: number }).code === 11000
    ) {
      const errorMsg = (error as { message?: string }).message ?? '';
      if (errorMsg.includes('email') || errorMsg.includes('uid_user_email')) {
        throw new Error(`User with email "${validated.email}" already exists`);
      }
      if (errorMsg.includes('id') || errorMsg.includes('uid_user_id')) {
        throw new Error(`User with ID "${validated.id}" already exists`);
      }
      throw new Error('User already exists (duplicate key violation)');
    }
    throw error;
  }

  return toPublicUser(doc);
}

/** Finds an operator user by normalized email including password hash. */
export async function findUserByEmail(db: Db, email: string): Promise<UserWithPasswordHash | null> {
  const normalizedEmail = email.trim().toLowerCase();
  const doc = await db
    .collection<UserDocument>(USERS_COLLECTION)
    .findOne({ email: normalizedEmail }, { projection: { _id: 0 } });
  return doc ? toUserWithPasswordHash(doc) : null;
}

/** Finds raw UserDocument by normalized email for internal security checks. */
export async function findUserDocumentByEmail(db: Db, email: string): Promise<UserDocument | null> {
  const normalizedEmail = email.trim().toLowerCase();
  const doc = await db
    .collection<UserDocument>(USERS_COLLECTION)
    .findOne({ email: normalizedEmail }, { projection: { _id: 0 } });
  return doc ? { ...doc } : null;
}

/** Finds an operator user by normalized email, returning safe public DTO. */
export async function findPublicUserByEmail(db: Db, email: string): Promise<User | null> {
  const normalizedEmail = email.trim().toLowerCase();
  const doc = await db
    .collection<UserDocument>(USERS_COLLECTION)
    .findOne({ email: normalizedEmail }, { projection: { passwordHash: 0, _id: 0 } });
  return doc ? toPublicUser(doc) : null;
}

/** Finds an operator user by ID, returning safe public DTO. */
export async function findUserById(db: Db, id: string): Promise<User | null> {
  const doc = await db
    .collection<UserDocument>(USERS_COLLECTION)
    .findOne({ id }, { projection: { passwordHash: 0, _id: 0 } });
  return doc ? toPublicUser(doc) : null;
}

/** Finds an operator user by ID including password hash. */
export async function findInternalUserById(
  db: Db,
  id: string
): Promise<UserWithPasswordHash | null> {
  const doc = await db
    .collection<UserDocument>(USERS_COLLECTION)
    .findOne({ id }, { projection: { _id: 0 } });
  return doc ? toUserWithPasswordHash(doc) : null;
}

/** Updates an operator user's status (active, suspended, invited). */
export async function updateUserStatus(db: Db, id: string, status: UserStatus): Promise<boolean> {
  const result = await db
    .collection<UserDocument>(USERS_COLLECTION)
    .updateOne({ id }, { $set: { status, updatedAt: new Date() } });
  return result.matchedCount > 0;
}

/** Records a failed login attempt, optionally applying a lockout timestamp. */
export async function recordFailedLogin(db: Db, id: string, lockUntil?: Date): Promise<void> {
  const update: Record<string, unknown> = {
    $inc: { failedLoginAttempts: 1 },
    $set: { updatedAt: new Date() },
  };
  if (lockUntil) {
    (update.$set as Record<string, unknown>).lockoutUntil = lockUntil;
  }
  await db.collection<UserDocument>(USERS_COLLECTION).updateOne({ id }, update);
}

/** Resets failed login attempts and clears lockout timestamp. */
export async function resetFailedLogins(db: Db, id: string): Promise<void> {
  await db.collection<UserDocument>(USERS_COLLECTION).updateOne(
    { id },
    {
      $set: {
        failedLoginAttempts: 0,
        lockoutUntil: null,
        updatedAt: new Date(),
      },
    }
  );
}
