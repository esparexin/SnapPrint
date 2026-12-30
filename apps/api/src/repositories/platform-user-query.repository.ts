import { Db } from 'mongodb';
import {
  ListPlatformUsersQuery,
  ListPlatformUsersQuerySchema,
  ListPlatformUsersResponse,
  ListPlatformUsersResponseSchema,
  PlatformUserCounts,
  PlatformUserItem,
  UserRole,
} from '@snapprint/contracts';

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

export async function listPlatformUsers(
  db: Db,
  queryInput: number | Partial<ListPlatformUsersQuery> = {}
): Promise<ListPlatformUsersResponse> {
  const normalizedInput = typeof queryInput === 'number' ? { limit: queryInput } : queryInput;
  const query = ListPlatformUsersQuerySchema.parse(normalizedInput);
  const limit = query.limit ?? 50;
  const skip = query.skip ?? 0;
  const scope = query.scope ?? 'all';

  const activeUsersFilter: Record<string, unknown> = { status: { $nin: ['deleted', 'closed'] } };
  const adminMemRows = await db
    .collection('user_memberships')
    .find(
      { role: 'platform_admin', status: { $in: ['active', 'invited', 'suspended'] } },
      { projection: { _id: 0, userId: 1 } }
    )
    .toArray();
  const adminUserIds = Array.from(new Set(adminMemRows.map((m) => m.userId as string)));

  const [allActiveCount, adminActiveCount] = await Promise.all([
    db.collection('users').countDocuments(activeUsersFilter),
    adminUserIds.length > 0
      ? db.collection('users').countDocuments({ ...activeUsersFilter, id: { $in: adminUserIds } })
      : Promise.resolve(0),
  ]);
  const counts: PlatformUserCounts = {
    all: allActiveCount,
    platform_admin: adminActiveCount,
    tenant: Math.max(0, allActiveCount - adminActiveCount),
  };

  const mongoFilter: Record<string, unknown> = { ...activeUsersFilter };
  if (scope === 'platform_admin') {
    mongoFilter.id = { $in: adminUserIds };
  } else if (scope === 'tenant' && adminUserIds.length > 0) {
    mongoFilter.id = { $nin: adminUserIds };
  }

  if (query.search) {
    const escaped = query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = { $regex: escaped, $options: 'i' };
    mongoFilter.$or = [{ email: regex }, { name: regex }];
  }

  const [users, total] = await Promise.all([
    db
      .collection('users')
      .find(mongoFilter, { projection: { _id: 0 } })
      .sort({ createdAt: -1, id: 1 })
      .skip(skip)
      .limit(limit)
      .toArray(),
    db.collection('users').countDocuments(mongoFilter),
  ]);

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

  return ListPlatformUsersResponseSchema.parse({ users: result, total, counts });
}
