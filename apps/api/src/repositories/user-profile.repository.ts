import { randomBytes } from 'node:crypto';
import { Db } from 'mongodb';
import {
  UpdateUserProfileRequest,
  UpdateUserProfileRequestSchema,
  User,
} from '@snapprint/contracts';
import { canCloseUserAccount } from '@snapprint/domain';
import { revokeAllUserSessions } from './operator-session.repository.js';
import { AUDIT_LOGS_COLLECTION, PlatformAuditLogDocument } from './platform-admin.repository.js';
import { toPublicUser, USERS_COLLECTION, UserDocument } from './user.repository.js';

/**
 * Updates an operator user profile with verified fields.
 * Performs duplicate email check if email is being updated.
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

  const updateFields: Record<string, unknown> = { updatedAt: now };
  let emailChanged = false;

  if (validated.name !== undefined) {
    updateFields.name = validated.name;
  }

  if (validated.email !== undefined) {
    const normalizedEmail = validated.email.trim().toLowerCase();
    if (normalizedEmail !== user.email.toLowerCase()) {
      const existing = await db
        .collection<UserDocument>(USERS_COLLECTION)
        .findOne(
          { email: normalizedEmail, id: { $ne: userId }, status: { $nin: ['deleted', 'closed'] } },
          { projection: { _id: 1 } }
        );
      if (existing) {
        throw new Error(`EMAIL_ALREADY_IN_USE: Email "${normalizedEmail}" is already in use`);
      }
      updateFields.email = normalizedEmail;
      emailChanged = true;
    }
  }

  if (validated.phone !== undefined) {
    updateFields.phone = validated.phone ? validated.phone.trim() : null;
  }

  if (validated.address !== undefined) {
    updateFields.address = validated.address ?? null;
  }

  await db
    .collection<UserDocument>(USERS_COLLECTION)
    .updateOne({ id: userId }, { $set: updateFields });

  if (emailChanged) {
    await revokeAllUserSessions(db, userId);
  }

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
