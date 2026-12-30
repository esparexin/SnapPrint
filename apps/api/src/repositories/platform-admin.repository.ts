import { Db } from 'mongodb';
import {
  ListPlatformStudiosQuery,
  ListPlatformStudiosResponse,
  ListPlatformStudiosResponseSchema,
  PlatformMetricsResponse,
  PlatformStudioItem,
  PlatformStudioItemSchema,
  SubscriptionPlanId,
  SubscriptionStatus,
} from '@snapprint/contracts';
import { STUDIOS_COLLECTION, StudioDocument } from './studio.repository.js';
import { buildStudioDirectoryFilter } from './platform-admin-directory-query.repository.js';

export { getPlatformStudioDetails } from './platform-studio-details.repository.js';
export {
  createPlatformAdminUser,
  listPlatformUsers,
  updatePlatformUserStatus,
} from './platform-user-admin.repository.js';

export {
  AUDIT_LOGS_COLLECTION,
  updateStudioStatusWithAudit,
  listPlatformAuditLogs,
} from './platform-admin-audit.repository.js';
export type { PlatformAuditLogDocument } from './platform-admin-audit.repository.js';

export async function getPlatformMetrics(db: Db): Promise<PlatformMetricsResponse> {
  const [
    totalStudios,
    activeStudios,
    onboardingStudios,
    suspendedStudios,
    totalOrdersCount,
    paymentAgg,
  ] = await Promise.all([
    db.collection(STUDIOS_COLLECTION).countDocuments({}),
    db.collection(STUDIOS_COLLECTION).countDocuments({ status: 'active' }),
    db
      .collection(STUDIOS_COLLECTION)
      .countDocuments({ status: { $in: ['onboarding', 'pending_review'] } }),
    db.collection(STUDIOS_COLLECTION).countDocuments({ status: 'suspended' }),
    db.collection('orders').countDocuments({}),
    typeof db.collection('payments').aggregate === 'function'
      ? db
          .collection('payments')
          .aggregate<{ total: number }>([
            { $match: { status: { $in: ['SUCCEEDED', 'completed'] } } },
            { $group: { _id: null, total: { $sum: '$amountMinor' } } },
          ])
          .toArray()
      : db
          .collection('payments')
          .find(
            { status: { $in: ['SUCCEEDED', 'completed'] } },
            { projection: { _id: 0, amountMinor: 1 } }
          )
          .toArray()
          .then((items) => [
            {
              _id: null,
              total: items.reduce(
                (s, p) => s + Number((p as Record<string, unknown>).amountMinor ?? 0),
                0
              ),
            },
          ]),
  ]);

  const totalPaidVolumeMinor = paymentAgg[0]?.total ?? 0;

  return {
    totalStudios,
    activeStudios,
    onboardingStudios,
    suspendedStudios,
    totalOrdersCount,
    totalPaidVolumeMinor,
    currency: 'INR',
  };
}

function toIsoString(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'string') return new Date(val).toISOString();
  return new Date().toISOString();
}

export function normalizeOptionalString(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function normalizeStudioPayment(payment: StudioDocument['payment']): StudioDocument['payment'] {
  if (!payment) return undefined;
  const razorpayKeyId = normalizeOptionalString(payment.razorpayKeyId);
  return {
    enableCounterPayment: Boolean(payment.enableCounterPayment),
    enableOnlinePayment: Boolean(payment.enableOnlinePayment),
    isRazorpayConfirmed: Boolean(payment.isRazorpayConfirmed),
    ...(razorpayKeyId ? { razorpayKeyId } : {}),
  };
}

export function toPlatformStudioItem(
  doc: StudioDocument,
  owner?: { name?: string; email?: string },
  printerCount?: number,
  subscription?: {
    plan: SubscriptionPlanId;
    status: SubscriptionStatus;
    startsAt?: string;
    expiresAt?: string;
  } | null
): PlatformStudioItem {
  const settingsContactEmail = normalizeOptionalString(doc.settings?.contactEmail);
  const topContactEmail = normalizeOptionalString(doc.contactEmail);
  const settingsContactPhone = normalizeOptionalString(doc.settings?.contactPhone);
  const topContactPhone = normalizeOptionalString(doc.contactPhone);

  return PlatformStudioItemSchema.parse({
    id: doc.id,
    slug: doc.slug,
    name: doc.name,
    status: doc.status,
    ownerUserId: normalizeOptionalString(doc.ownerUserId),
    ownerName: normalizeOptionalString(owner?.name),
    ownerEmail: normalizeOptionalString(owner?.email) ?? settingsContactEmail ?? topContactEmail,
    contactPhone: settingsContactPhone ?? topContactPhone,
    contactEmail: settingsContactEmail ?? topContactEmail,
    isAcceptingOrders:
      typeof doc.settings?.isAcceptingOrders === 'boolean'
        ? doc.settings.isAcceptingOrders
        : undefined,
    printerCount: printerCount ?? 0,
    payment: normalizeStudioPayment(doc.payment),
    subscription: subscription ?? undefined,
    createdAt: toIsoString(doc.createdAt),
    updatedAt: toIsoString(doc.updatedAt),
  });
}

export async function listPlatformStudios(
  db: Db,
  query: ListPlatformStudiosQuery
): Promise<ListPlatformStudiosResponse> {
  const filter = await buildStudioDirectoryFilter(db, query);
  const limit = Math.min(Math.max(1, query.limit ?? 50), 100);
  const skip = Math.max(0, query.skip ?? 0);
  const sortOrder = query.sortDir === 'asc' ? 1 : -1;

  const [paginated, total] = await Promise.all([
    db
      .collection(STUDIOS_COLLECTION)
      .find(filter, { projection: { _id: 0 } })
      .sort({ createdAt: sortOrder, id: 1 })
      .skip(skip)
      .limit(limit)
      .toArray() as unknown as Promise<StudioDocument[]>,
    db.collection(STUDIOS_COLLECTION).countDocuments(filter),
  ]);

  const ownerUserIds = Array.from(
    new Set(paginated.map((s) => s.ownerUserId).filter(Boolean))
  ) as string[];
  const owners =
    ownerUserIds.length > 0
      ? await db
          .collection('users')
          .find({ id: { $in: ownerUserIds } }, { projection: { _id: 0, id: 1, name: 1, email: 1 } })
          .toArray()
      : [];
  const ownerMap = new Map(
    owners.map((u) => [u.id as string, { name: u.name as string, email: u.email as string }])
  );

  const sIds = paginated.map((s) => s.id);
  const [printers, rawSubs] = await Promise.all([
    sIds.length > 0
      ? db
          .collection('studio_printers')
          .find({ studioId: { $in: sIds } }, { projection: { _id: 0, studioId: 1 } })
          .toArray()
      : [],
    sIds.length > 0
      ? db
          .collection('subscriptions')
          .find({ studioId: { $in: sIds } }, { projection: { _id: 0 } })
          .toArray()
      : [],
  ]);

  const printerMap = new Map<string, number>();
  for (const p of printers) {
    const sId = (p as { studioId?: string }).studioId;
    if (sId) printerMap.set(sId, (printerMap.get(sId) ?? 0) + 1);
  }

  const subMap = new Map<
    string,
    {
      plan: SubscriptionPlanId;
      status: SubscriptionStatus;
      startsAt?: string;
      expiresAt?: string;
    }
  >();
  for (const sub of rawSubs) {
    const s = sub as Record<string, unknown>;
    const sId = s.studioId as string | undefined;
    if (sId && s.plan) {
      const isAct = s.expiresAt
        ? new Date(s.expiresAt as string).getTime() > Date.now()
        : s.status === 'active';
      subMap.set(sId, {
        plan: s.plan as SubscriptionPlanId,
        status: isAct ? 'active' : 'expired',
        startsAt: s.startsAt ? toIsoString(s.startsAt) : undefined,
        expiresAt: s.expiresAt ? toIsoString(s.expiresAt) : undefined,
      });
    }
  }

  return ListPlatformStudiosResponseSchema.parse({
    studios: paginated.map((s) =>
      toPlatformStudioItem(
        s,
        s.ownerUserId ? ownerMap.get(s.ownerUserId) : undefined,
        printerMap.get(s.id) ?? 0,
        subMap.get(s.id)
      )
    ),
    total,
  });
}
