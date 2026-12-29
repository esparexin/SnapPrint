import { randomBytes } from 'node:crypto';
import { Db } from 'mongodb';
import {
  CreatePlatformAdminUserRequest,
  CreatePlatformAdminUserRequestSchema,
  ListPlatformUsersResponse,
  ListPlatformUsersResponseSchema,
  PlatformUserItem,
  PlatformUserItemSchema,
  UserRole,
} from '@snapprint/contracts';
import {
  AUDIT_LOGS_COLLECTION,
  normalizeOptionalString,
  PlatformAuditLogDocument,
} from './platform-admin.repository.js';
import { revokeAllUserSessions } from './operator-session.repository.js';

function toIsoString(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  return typeof val === 'string' ? new Date(val).toISOString() : new Date().toISOString();
}

function normalizePlatformUserStatus(status: unknown): PlatformUserItem['status'] {
  if (status === 'suspended') return 'suspended';
  return status === 'invited' || status === 'pending_verification'
    ? 'pending_verification'
    : 'active';
}

const MEMBERSHIP_STATUS_RANK: Record<string, number> = { active: 3, invited: 2, suspended: 1 };
const MEMBERSHIP_ROLE_RANK: Record<string, number> = {
  platform_admin: 3,
  studio_owner: 2,
  studio_staff: 1,
};

function membershipPriority(m: Record<string, unknown>): number {
  const s = typeof m.status === 'string' ? (MEMBERSHIP_STATUS_RANK[m.status] ?? 0) : 0;
  const r = typeof m.role === 'string' ? (MEMBERSHIP_ROLE_RANK[m.role] ?? 0) : 0;
  return s * 10 + r;
}

export async function listPlatformUsers(db: Db, limit = 50): Promise<ListPlatformUsersResponse> {
  const activeUsersFilter = { status: { $nin: ['deleted', 'closed'] } };
  const users = await db
    .collection('users')
    .find(activeUsersFilter, { projection: { _id: 0 } })
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray();

  const userIds = users.map((u) => u.id as string);
  const memberships =
    userIds.length > 0
      ? await db
          .collection('user_memberships')
          .find(
            { userId: { $in: userIds }, status: { $in: ['active', 'invited', 'suspended'] } },
            { projection: { _id: 0 } }
          )
          .toArray()
      : [];

  const membershipMap = new Map<string, { role: string; studioId?: string; score: number }>();
  for (const m of memberships) {
    const score = membershipPriority(m);
    const existing = membershipMap.get(m.userId);
    if (!existing || score > existing.score) {
      membershipMap.set(m.userId, { role: m.role, studioId: m.studioId, score });
    }
  }

  const studioIds = Array.from(
    new Set(
      Array.from(membershipMap.values())
        .map((m) => m.studioId)
        .filter((id): id is string => Boolean(id && id !== 'platform_scope'))
    )
  );
  const studioNameMap = new Map<string, string>();
  if (studioIds.length > 0) {
    const studios = await db
      .collection('studios')
      .find({ id: { $in: studioIds } }, { projection: { _id: 0, id: 1, name: 1 } })
      .toArray();
    for (const s of studios) {
      if (typeof s.name === 'string' && s.name.trim()) {
        studioNameMap.set(s.id as string, s.name.trim());
      }
    }
  }

  const result: PlatformUserItem[] = users.map((u) => {
    const mem = membershipMap.get(u.id);
    const sId = mem?.studioId || null;
    const studioName =
      sId === 'platform_scope'
        ? 'Platform Administration'
        : sId
          ? (studioNameMap.get(sId) ?? null)
          : null;
    return {
      id: u.id,
      email: u.email,
      name: u.name,
      phone: typeof u.phone === 'string' && u.phone.trim() ? u.phone.trim() : undefined,
      status: normalizePlatformUserStatus(u.status),
      role: (mem?.role || 'studio_owner') as UserRole,
      studioId: sId,
      studioName,
      createdAt: toIsoString(u.createdAt),
    };
  });

  return ListPlatformUsersResponseSchema.parse({
    users: result,
    total: await db.collection('users').countDocuments(activeUsersFilter),
  });
}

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
    await db
      .collection('user_memberships')
      .updateOne(membershipFilter, {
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
