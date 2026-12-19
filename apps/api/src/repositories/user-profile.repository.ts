import { randomBytes } from 'node:crypto';
import { Db } from 'mongodb';
import {
  UpdateUserProfileRequest,
  UpdateUserProfileRequestSchema,
  User,
} from '@snapprint/contracts';
import { canCloseUserAccount, isAccountLockedOut } from '@snapprint/domain';
import { MAX_FAILED_LOGIN_ATTEMPTS } from '../auth-utils.js';
import { revokeAllUserSessions } from './operator-session.repository.js';
import { AUDIT_LOGS_COLLECTION, PlatformAuditLogDocument } from './platform-admin.repository.js';
import { normalizeOptionalString } from './platform-admin.repository.js';
import { mapUserAddress, toPublicUser, USERS_COLLECTION, UserDocument } from './user.repository.js';

/**
 * Updates non-identity profile fields (name, phone, address) for an active, unlocked operator.
 * Login email replacement is strictly gated by OTP verification in email-change.repository.ts.
 */
export async function updateUserProfile(
  db: Db,
  userId: string,
  input: UpdateUserProfileRequest
): Promise<User> {
  const validated = UpdateUserProfileRequestSchema.parse(input);
  const now = new Date();

  const user = await db
    .collection<UserDocument>(USERS_COLLECTION)
    .findOne({ id: userId }, { projection: { passwordHash: 0, _id: 0 } });

  if (!user || user.status !== 'active') {
    throw new Error('USER_NOT_FOUND: Operator account not found or is inactive');
  }

  if (isAccountLockedOut(user, MAX_FAILED_LOGIN_ATTEMPTS, now)) {
    throw new Error('ACCOUNT_LOCKED: Account is temporarily locked');
  }

  const setFields: Record<string, unknown> = { updatedAt: now };
  const unsetFields: Record<string, ''> = {};

  if (validated.name !== undefined) {
    setFields.name = validated.name;
  }

  if (validated.phone !== undefined) {
    const normalizedPhone = normalizeOptionalString(validated.phone);
    if (normalizedPhone !== undefined) {
      setFields.phone = normalizedPhone;
    } else {
      unsetFields.phone = '';
    }
  }

  if (validated.address !== undefined) {
    const normalizedAddress = mapUserAddress(validated.address);
    if (normalizedAddress !== undefined) {
      setFields.address = normalizedAddress;
    } else {
      unsetFields.address = '';
    }
  }

  const updateOp: { $set: Record<string, unknown>; $unset?: Record<string, ''> } = {
    $set: setFields,
  };
  if (Object.keys(unsetFields).length > 0) {
    updateOp.$unset = unsetFields;
  }

  await db
    .collection<UserDocument>(USERS_COLLECTION)
    .updateOne({ id: userId, status: 'active' }, updateOp);

  const updatedDoc = await db
    .collection<UserDocument>(USERS_COLLECTION)
    .findOne({ id: userId }, { projection: { passwordHash: 0, _id: 0 } });

  if (!updatedDoc) {
    throw new Error('USER_UPDATE_FAILED: Failed to fetch updated user record');
  }

  return toPublicUser(updatedDoc);
}

/**
 * Executes operator account closure with safety preconditions, membership revocation,
 * studio suspension, session termination, and audit logging.
 */
export async function closeUserAccount(
  db: Db,
  userId: string,
  actorId: string,
  reason?: string
): Promise<{ success: boolean }> {
  const now = new Date();

  const user = await db
    .collection<UserDocument>(USERS_COLLECTION)
    .findOne({ id: userId }, { projection: { _id: 0 } });

  if (!user || user.status === 'closed' || user.status === 'deleted') {
    throw new Error('ACCOUNT_ALREADY_CLOSED: Account is already closed or does not exist');
  }

  const memberships = await db
    .collection('user_memberships')
    .find({ userId, status: 'active' }, { projection: { _id: 0 } })
    .toArray();

  const ownedStudioIds = memberships
    .filter((m) => m.role === 'studio_owner' && m.studioId)
    .map((m) => m.studioId as string);

  const activeOrdersCount =
    ownedStudioIds.length > 0
      ? await db.collection('orders').countDocuments({
          studioId: { $in: ownedStudioIds },
          status: { $in: ['submitted', 'processing', 'ready'] },
        })
      : 0;

  const activeJobsCount =
    ownedStudioIds.length > 0
      ? await db.collection('print_jobs').countDocuments({
          studioId: { $in: ownedStudioIds },
          status: { $in: ['pending', 'processing'] },
        })
      : 0;

  const highestRole = memberships.some((m) => m.role === 'platform_admin')
    ? 'platform_admin'
    : ownedStudioIds.length > 0
      ? 'studio_owner'
      : 'studio_staff';

  const check = canCloseUserAccount({
    role: highestRole,
    activeOrdersCount,
    activeJobsCount,
  });

  if (!check.allowed) {
    throw new Error(`ACCOUNT_CLOSURE_PREVENTED: ${check.reason}`);
  }

  // 1. Soft-delete user
  await db.collection<UserDocument>(USERS_COLLECTION).updateOne(
    { id: userId },
    {
      $set: {
        status: 'closed',
        deletedAt: now,
        deletedBy: actorId,
        deletionReason: reason ?? 'User requested account closure',
        updatedAt: now,
      },
    }
  );

  // 2. Revoke memberships
  await db
    .collection('user_memberships')
    .updateMany({ userId }, { $set: { status: 'closed', updatedAt: now } });

  // 3. Suspend owned studios
  if (ownedStudioIds.length > 0) {
    await db
      .collection('studios')
      .updateMany(
        { id: { $in: ownedStudioIds } },
        { $set: { status: 'suspended', isAcceptingOrders: false, updatedAt: now } }
      );
  }

  // 4. Revoke all active sessions
  await revokeAllUserSessions(db, userId);

  // 5. Audit log
  const auditEntry: PlatformAuditLogDocument = {
    id: `audit_${Date.now()}_${randomBytes(6).toString('hex')}`,
    timestamp: now,
    actorId,
    action: 'user.account_closed',
    targetType: 'user',
    targetId: userId,
    metadata: { email: user.email, reason: reason ?? 'User requested account closure' },
  };
  await db.collection(AUDIT_LOGS_COLLECTION).insertOne(auditEntry);

  return { success: true };
}
