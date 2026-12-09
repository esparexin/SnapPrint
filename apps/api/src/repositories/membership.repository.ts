import { Db } from 'mongodb';
import {
  StudioIdSchema,
  UserIdSchema,
  UserMembership,
  UserMembershipSchema,
  UserRole,
  UserRoleSchema,
  UserStatus,
  UserStatusSchema,
  z,
} from '@snapprint/contracts';

export const USER_MEMBERSHIPS_COLLECTION = 'user_memberships';

export interface UserMembershipDocument {
  userId: string;
  studioId: string | null;
  role: UserRole;
  status: UserStatus;
  createdAt: Date;
}

export const CreateUserMembershipInputSchema = z.object({
  userId: UserIdSchema,
  studioId: StudioIdSchema.nullable(),
  role: UserRoleSchema,
  status: UserStatusSchema.optional().default('active'),
});

export type CreateUserMembershipInput = z.input<typeof CreateUserMembershipInputSchema>;

export function toMembershipContract(
  doc: UserMembershipDocument,
  studioName?: string
): UserMembership {
  const validStudioName = typeof studioName === 'string' ? studioName.trim() : '';
  return UserMembershipSchema.parse({
    userId: doc.userId,
    studioId: doc.studioId,
    ...(validStudioName ? { studioName: validStudioName } : {}),
    role: doc.role,
    status: doc.status,
    createdAt:
      doc.createdAt instanceof Date
        ? doc.createdAt.toISOString()
        : new Date(doc.createdAt).toISOString(),
  });
}

export async function createUserMembership(
  db: Db,
  input: CreateUserMembershipInput
): Promise<UserMembership> {
  const validated = CreateUserMembershipInputSchema.parse(input);
  const now = new Date();

  const doc: UserMembershipDocument = {
    userId: validated.userId,
    studioId: validated.studioId,
    role: validated.role,
    status: validated.status,
    createdAt: now,
  };

  await db.collection<UserMembershipDocument>(USER_MEMBERSHIPS_COLLECTION).insertOne(doc);
  return toMembershipContract(doc);
}

export async function findUserMemberships(db: Db, userId: string): Promise<UserMembership[]> {
  const docs = await db
    .collection<UserMembershipDocument>(USER_MEMBERSHIPS_COLLECTION)
    .find({ userId, status: 'active' }, { projection: { _id: 0 } })
    .toArray();

  const studioIds = Array.from(
    new Set(
      docs
        .map((d) => d.studioId)
        .filter((id): id is string => Boolean(id && id !== 'platform_scope'))
    )
  );
  const studioNameMap = new Map<string, string>();
  if (studioIds.length > 0) {
    const studios = await db
      .collection<{ id: string; name?: string }>('studios')
      .find({ id: { $in: studioIds } }, { projection: { _id: 0, id: 1, name: 1 } })
      .toArray();
    for (const s of studios) {
      if (s.name?.trim()) studioNameMap.set(s.id, s.name.trim());
    }
  }

  return docs.map((d) =>
    toMembershipContract(d, d.studioId ? studioNameMap.get(d.studioId) : undefined)
  );
}

export async function findUserMembershipForStudio(
  db: Db,
  userId: string,
  studioId: string | null
): Promise<UserMembership | null> {
  const doc = await db
    .collection<UserMembershipDocument>(USER_MEMBERSHIPS_COLLECTION)
    .findOne({ userId, studioId }, { projection: { _id: 0 } });

  return doc ? toMembershipContract(doc) : null;
}

export async function findMembershipsByStudio(db: Db, studioId: string): Promise<UserMembership[]> {
  const docs = await db
    .collection<UserMembershipDocument>(USER_MEMBERSHIPS_COLLECTION)
    .find({ studioId }, { projection: { _id: 0 } })
    .toArray();

  return docs.map((d) => toMembershipContract(d));
}

export async function updateMembershipStatus(
  db: Db,
  userId: string,
  studioId: string | null,
  status: UserStatus
): Promise<boolean> {
  const result = await db
    .collection<UserMembershipDocument>(USER_MEMBERSHIPS_COLLECTION)
    .updateOne({ userId, studioId }, { $set: { status } });

  return result.matchedCount > 0;
}
