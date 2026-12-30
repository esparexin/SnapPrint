import { Db } from 'mongodb';
import {
  ADMIN_PAGE_SIZE_DEFAULT,
  ADMIN_PAGE_SIZE_MAX,
  ListPlatformSubscriptionsQuery,
  ListPlatformSubscriptionsQuerySchema,
  ListPlatformSubscriptionsResponse,
  ListPlatformSubscriptionsResponseSchema,
  PlatformSubscriptionCounts,
  SubscriptionPlanId,
  SubscriptionStatus,
} from '@snapprint/contracts';
import { isSubscriptionActive } from '@snapprint/domain';
import { toPlatformStudioItem } from './platform-admin.repository.js';
import { STUDIOS_COLLECTION, StudioDocument } from './studio.repository.js';

interface SubSummary {
  plan: SubscriptionPlanId;
  status: SubscriptionStatus;
  startsAt?: string;
  expiresAt?: string;
}

function toIsoString(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'string') return new Date(val).toISOString();
  return new Date().toISOString();
}

export async function listPlatformSubscriptions(
  db: Db,
  queryInput: Partial<ListPlatformSubscriptionsQuery> = {}
): Promise<ListPlatformSubscriptionsResponse> {
  const query = ListPlatformSubscriptionsQuerySchema.parse(queryInput);
  const [rawStudios, rawSubs] = await Promise.all([
    db
      .collection<Pick<StudioDocument, 'id' | 'slug' | 'name'>>(STUDIOS_COLLECTION)
      .find({}, { projection: { _id: 0, id: 1, slug: 1, name: 1 } })
      .toArray(),
    db
      .collection('subscriptions')
      .find(
        {},
        { projection: { _id: 0, studioId: 1, plan: 1, status: 1, startsAt: 1, expiresAt: 1 } }
      )
      .toArray(),
  ]);

  const now = new Date();
  const subMap = new Map<string, SubSummary>();
  for (const sub of rawSubs) {
    const s = sub as Record<string, unknown>;
    const sId = s.studioId as string | undefined;
    if (!sId || !s.plan) continue;
    const active = s.expiresAt
      ? isSubscriptionActive(s.expiresAt as Date | string, now)
      : s.status === 'active';
    subMap.set(sId, {
      plan: s.plan as SubscriptionPlanId,
      status: active ? 'active' : 'expired',
      startsAt: s.startsAt ? toIsoString(s.startsAt) : undefined,
      expiresAt: s.expiresAt ? toIsoString(s.expiresAt) : undefined,
    });
  }

  const counts: PlatformSubscriptionCounts = {
    total: rawStudios.length,
    active: 0,
    free: 0,
    paid: 0,
    expired: 0,
    none: 0,
  };
  for (const st of rawStudios) {
    const sub = subMap.get(st.id);
    if (!sub) counts.none += 1;
    else if (sub.status === 'active') {
      counts.active += 1;
      if (sub.plan === 'free') counts.free += 1;
      else counts.paid += 1;
    } else counts.expired += 1;
  }

  const q = query.search?.toLowerCase() ?? '';
  const filterKind = query.filter ?? 'all';
  const filtered = rawStudios.filter((st) => {
    if (q && !st.name.toLowerCase().includes(q) && !st.slug.toLowerCase().includes(q)) return false;
    const sub = subMap.get(st.id);
    const active = sub?.status === 'active';
    if (filterKind === 'active') return active;
    if (filterKind === 'none') return !sub;
    if (filterKind === 'free') return sub?.plan === 'free' && active;
    if (filterKind === 'paid') return Boolean(sub) && sub?.plan !== 'free' && active;
    if (filterKind === 'expired') return sub?.status === 'expired';
    return true;
  });

  const mult = (query.sortDir ?? 'asc') === 'asc' ? 1 : -1;
  const sortBy = query.sortBy ?? 'studio';
  filtered.sort((a, b) => {
    const subA = subMap.get(a.id);
    const subB = subMap.get(b.id);
    let cmp = 0;
    if (sortBy === 'studio') cmp = a.name.localeCompare(b.name);
    else if (sortBy === 'category') {
      const catA = !subA ? 'none' : subA.plan === 'free' ? 'free' : 'paid';
      const catB = !subB ? 'none' : subB.plan === 'free' ? 'free' : 'paid';
      cmp = catA.localeCompare(catB);
    } else if (sortBy === 'plan') {
      cmp = (subA?.plan ?? '').localeCompare(subB?.plan ?? '');
    } else if (sortBy === 'startsAt') {
      const tA = subA?.startsAt ? new Date(subA.startsAt).getTime() : 0;
      const tB = subB?.startsAt ? new Date(subB.startsAt).getTime() : 0;
      cmp = tA - tB;
    } else {
      const tA = subA?.expiresAt ? new Date(subA.expiresAt).getTime() : 0;
      const tB = subB?.expiresAt ? new Date(subB.expiresAt).getTime() : 0;
      cmp = tA - tB;
    }
    return cmp !== 0 ? cmp * mult : a.id.localeCompare(b.id);
  });

  const limit = Math.min(query.limit ?? ADMIN_PAGE_SIZE_DEFAULT, ADMIN_PAGE_SIZE_MAX);
  const skip = query.skip ?? 0;
  const pageIds = filtered.slice(skip, skip + limit).map((s) => s.id);
  const fullPageStudios =
    pageIds.length > 0
      ? ((await db
          .collection<StudioDocument>(STUDIOS_COLLECTION)
          .find({ id: { $in: pageIds } }, { projection: { _id: 0, razorpayKeySecret: 0 } })
          .toArray()) as unknown as StudioDocument[])
      : [];
  const studioById = new Map(fullPageStudios.map((s) => [s.id, s]));
  const pageDocs = pageIds
    .map((id) => studioById.get(id))
    .filter((doc): doc is StudioDocument => Boolean(doc));

  const ownerIds = Array.from(
    new Set(pageDocs.map((s) => s.ownerUserId).filter(Boolean))
  ) as string[];

  const [owners, printers] = await Promise.all([
    ownerIds.length > 0
      ? db
          .collection('users')
          .find({ id: { $in: ownerIds } }, { projection: { _id: 0, id: 1, name: 1, email: 1 } })
          .toArray()
      : Promise.resolve([]),
    pageIds.length > 0
      ? db
          .collection('studio_printers')
          .find({ studioId: { $in: pageIds } }, { projection: { _id: 0, studioId: 1 } })
          .toArray()
      : Promise.resolve([]),
  ]);

  const ownerMap = new Map(
    owners.map((u) => [u.id as string, { name: u.name as string, email: u.email as string }])
  );
  const printerMap = new Map<string, number>();
  for (const p of printers) {
    const sId = (p as { studioId?: string }).studioId;
    if (sId) printerMap.set(sId, (printerMap.get(sId) ?? 0) + 1);
  }

  return ListPlatformSubscriptionsResponseSchema.parse({
    studios: pageDocs.map((s) =>
      toPlatformStudioItem(
        s,
        s.ownerUserId ? ownerMap.get(s.ownerUserId) : undefined,
        printerMap.get(s.id) ?? 0,
        subMap.get(s.id)
      )
    ),
    total: filtered.length,
    counts,
  });
}
