import { Db } from 'mongodb';
import {
  DeletedUserItem,
  ListDeletedUsersQuery,
  ListDeletedUsersQuerySchema,
  ListDeletedUsersResponse,
} from '@snapprint/contracts';
import { USERS_COLLECTION, UserDocument } from './user.repository.js';

function toIsoString(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'string') return new Date(val).toISOString();
  return new Date().toISOString();
}

/**
 * Lists soft-deleted and closed operator/admin accounts for platform administration.
 * Employs server-side filtering, sorting, and pagination.
 */
export async function listDeletedUsers(
  db: Db,
  queryInput?: Partial<ListDeletedUsersQuery>
): Promise<ListDeletedUsersResponse> {
  const query = ListDeletedUsersQuerySchema.parse(queryInput ?? {});
  const filter: Record<string, unknown> = {
    status: { $in: ['deleted', 'closed'] },
  };

  if (query.search) {
    const escaped = query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { email: { $regex: escaped, $options: 'i' } },
      { name: { $regex: escaped, $options: 'i' } },
    ];
  }

  const limit = query.limit ?? 50;
  const skip = query.skip ?? 0;

  const [docs, total] = await Promise.all([
    db
      .collection<UserDocument>(USERS_COLLECTION)
      .find(filter, { projection: { passwordHash: 0, _id: 0 } })
      .sort({ deletedAt: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .toArray(),
    db.collection(USERS_COLLECTION).countDocuments(filter),
  ]);

  const userIds = docs.map((d) => d.id);
  const memberships =
    userIds.length > 0
      ? await db
          .collection('user_memberships')
          .find({ userId: { $in: userIds } }, { projection: { _id: 0 } })
          .toArray()
      : [];

  const membershipMap = new Map<string, { role: string; studioId?: string }>();
  for (const m of memberships) {
    if (!membershipMap.has(m.userId) || m.role === 'platform_admin') {
      membershipMap.set(m.userId, { role: m.role, studioId: m.studioId });
    }
  }

  const users: DeletedUserItem[] = docs.map((doc) => {
    const mem = membershipMap.get(doc.id);
    return {
      id: doc.id,
      email: doc.email,
      name: doc.name,
      phone: doc.phone ?? undefined,
      status: (doc.status === 'deleted' ? 'deleted' : 'closed') as 'deleted' | 'closed',
      role: (mem?.role || 'studio_owner') as 'platform_admin' | 'studio_owner' | 'studio_staff',
      studioId: mem?.studioId ?? null,
      deletedAt: toIsoString(doc.deletedAt ?? doc.updatedAt),
      deletedBy: doc.deletedBy || doc.id,
      deletionReason: doc.deletionReason ?? undefined,
      createdAt: toIsoString(doc.createdAt),
    };
  });

  return { users, total };
}
