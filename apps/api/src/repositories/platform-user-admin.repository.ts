import { randomBytes } from 'node:crypto';
import { Db } from 'mongodb';
import {
  CreatePlatformAdminUserRequest,
  CreatePlatformAdminUserRequestSchema,
  PlatformUserItem,
  PlatformUserItemSchema,
} from '@snapprint/contracts';
import {
  AUDIT_LOGS_COLLECTION,
  normalizeOptionalString,
  PlatformAuditLogDocument,
} from './platform-admin.repository.js';
import { revokeAllUserSessions } from './operator-session.repository.js';

export { listPlatformUsers } from './platform-user-query.repository.js';

export async function createPlatformAdminUser(
  db: Db,
  input: CreatePlatformAdminUserRequest,
  actorId: string
): Promise<PlatformUserItem> {
  const validated = CreatePlatformAdminUserRequestSchema.parse(input);
  const normalizedEmail = validated.email;
  const normalizedPhone = normalizeOptionalString(validated.phone);
  const now = new Date();

  const existingUser = await db
    .collection('users')
    .findOne({ email: normalizedEmail }, { projection: { _id: 0 } });
  let userId: string;

  if (!existingUser) {
    userId = `user_${randomBytes(12).toString('hex')}`;
    await db.collection('users').insertOne({
      id: userId,
      email: normalizedEmail,
      name: validated.name,
      ...(normalizedPhone !== undefined ? { phone: normalizedPhone } : {}),
      status: 'active',
      passwordHash: null,
      failedLoginAttempts: 0,
      createdAt: now,
      updatedAt: now,
    });
  } else {
    userId = existingUser.id as string;
    await db.collection('users').updateOne(
      { id: userId },
      {
        $set: {
          name: validated.name,
          status: 'active',
          updatedAt: now,
          ...(normalizedPhone !== undefined ? { phone: normalizedPhone } : {}),
        },
      }
    );
  }
  const membershipFilter = { userId, role: 'platform_admin' };
  const existingMembership = await db
    .collection('user_memberships')
    .findOne(membershipFilter, { projection: { _id: 0 } });
  if (!existingMembership) {
    await db.collection('user_memberships').insertOne({
      id: `mem_${randomBytes(12).toString('hex')}`,
      userId,
      studioId: 'platform_scope',
      role: 'platform_admin',
      status: 'active',
      createdAt: now,
      updatedAt: now,
    });
  } else {
    await db.collection('user_memberships').updateOne(membershipFilter, {
      $set: { status: 'active', studioId: 'platform_scope', updatedAt: now },
    });
  }
  await db.collection(AUDIT_LOGS_COLLECTION).insertOne({
    id: `audit_${Date.now()}_${randomBytes(6).toString('hex')}`,
    timestamp: now,
    actorId,
    action: 'user.platform_admin_created',
    targetType: 'user',
    targetId: userId,
    metadata: { email: normalizedEmail, name: validated.name },
  } satisfies PlatformAuditLogDocument);

  return PlatformUserItemSchema.parse({
    id: userId,
    email: normalizedEmail,
    name: validated.name,
    ...(normalizedPhone !== undefined ? { phone: normalizedPhone } : {}),
    status: 'active',
    role: 'platform_admin',
    studioId: 'platform_scope',
    createdAt: now.toISOString(),
  });
}

export async function updatePlatformUserStatus(
  db: Db,
  userId: string,
  newStatus: 'active' | 'suspended',
  actorId: string
): Promise<{ success: boolean; userId: string; status: 'active' | 'suspended' }> {
  if (userId === actorId && newStatus === 'suspended') {
    throw new Error('SELF_SUSPENSION_PREVENTED: Cannot suspend your own platform admin account.');
  }

  const now = new Date();
  const user = await db
    .collection('users')
    .findOne({ id: userId }, { projection: { _id: 0, id: 1 } });
  if (!user) {
    throw new Error('USER_NOT_FOUND: User does not exist.');
  }

  await db
    .collection('users')
    .updateOne({ id: userId }, { $set: { status: newStatus, updatedAt: now } });
  await db
    .collection('user_memberships')
    .updateMany({ userId }, { $set: { status: newStatus, updatedAt: now } });

  if (newStatus === 'suspended') {
    await revokeAllUserSessions(db, userId);
  }

  const auditEntry: PlatformAuditLogDocument = {
    id: `audit_${Date.now()}_${randomBytes(6).toString('hex')}`,
    timestamp: now,
    actorId,
    action: 'user.status_change',
    targetType: 'user',
    targetId: userId,
    metadata: { previousStatus: user.status, newStatus },
  };
  await db.collection(AUDIT_LOGS_COLLECTION).insertOne(auditEntry);

  return { success: true, userId, status: newStatus };
}
