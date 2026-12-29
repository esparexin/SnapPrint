import { Db } from 'mongodb';
import {
  DeletedUserItem,
  ListDeletedUsersQuery,
  ListDeletedUsersQuerySchema,
  ListDeletedUsersResponse,
  ListDeletedUsersResponseSchema,
} from '@snapprint/contracts';
import { normalizeOptionalString } from './platform-admin.repository.js';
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

  const studioIds = Array.from(
    new Set(
      Array.from(membershipMap.values())
        .map((m) => m.studioId)
        .filter((id): id is string => Boolean(id && id !== 'platform_scope'))
    )
  );
  const actorIds = Array.from(
    new Set(
      docs.map((d) => d.deletedBy).filter((id): id is string => Boolean(id && id !== 'system'))
    )
  );

  const [studios, actors] = await Promise.all([
    studioIds.length > 0
      ? db
          .collection('studios')
          .find({ id: { $in: studioIds } }, { projection: { _id: 0, id: 1, name: 1 } })
          .toArray()
      : Promise.resolve([]),
    actorIds.length > 0
      ? db
          .collection<UserDocument>(USERS_COLLECTION)
          .find({ id: { $in: actorIds } }, { projection: { _id: 0, id: 1, name: 1, email: 1 } })
          .toArray()
      : Promise.resolve([]),
  ]);

  const studioNameMap = new Map<string, string>();
  for (const s of studios) {
    if (typeof s.name === 'string' && s.name.trim()) {
      studioNameMap.set(s.id as string, s.name.trim());
    }
  }
  const actorLabelMap = new Map<string, string>();
  for (const a of actors) {
    const label = a.name?.trim() || a.email?.trim();
    if (label) actorLabelMap.set(a.id, label);
  }

  const users: DeletedUserItem[] = docs.map((doc) => {
    const mem = membershipMap.get(doc.id);
    const sId = mem?.studioId ?? null;
    const studioName =
      sId === 'platform_scope'
        ? 'Global / Platform'
        : sId
          ? (studioNameMap.get(sId) ?? null)
          : null;
    const deletedBy = doc.deletedBy || doc.id;
    const deletedByLabel =
      deletedBy === doc.id
        ? doc.status === 'closed'
          ? 'Account owner'
          : doc.name
        : deletedBy === 'system'
          ? 'System'
          : (actorLabelMap.get(deletedBy) ?? 'Administrator');

    return {
      id: doc.id,
      email: doc.email,
      name: doc.name,
      phone: normalizeOptionalString(doc.phone),
      status: (doc.status === 'deleted' ? 'deleted' : 'closed') as 'deleted' | 'closed',
      role: (mem?.role || 'studio_owner') as 'platform_admin' | 'studio_owner' | 'studio_staff',
      studioId: sId,
      studioName,
      deletedAt: toIsoString(doc.deletedAt ?? doc.updatedAt),
      deletedBy,
      deletedByLabel,
      deletionReason: normalizeOptionalString(doc.deletionReason),
      createdAt: toIsoString(doc.createdAt),
    };
  });

  return ListDeletedUsersResponseSchema.parse({ users, total });
}
