import { Db } from 'mongodb';
import {
  StudioSubscriptionRecord,
  StudioSubscriptionRecordSchema,
  SubscriptionPlanId,
  SubscriptionStatus,
} from '@snapprint/contracts';
import {
  evaluateOrderFulfillmentEntitlement,
  evaluateStorefrontCheckoutAvailability,
  extendSubscription,
  isPrinterEligible,
  isSubscriptionActive,
  StorefrontCheckoutAvailabilityDecision,
} from '@snapprint/domain';
import { findOrderById } from './order.repository.js';
import { listPaymentsByOrder } from './payment.repository.js';
import {
  hasActivePrinterAssigned,
  hasOnlineAgentDevice,
  listStudioPrintersAndAgentLiveness,
} from './printer.repository.js';

export {
  SUBSCRIPTION_ORDERS_COLLECTION,
  type SubscriptionOrderDocument,
  createSubscriptionOrder,
  findSubscriptionOrderByGatewayOrderId,
  updateSubscriptionOrderStatus,
} from './subscription-order.repository.js';

export const SUBSCRIPTIONS_COLLECTION = 'subscriptions';

export interface StudioSubscriptionDocument {
  studioId: string;
  plan: SubscriptionPlanId;
  status: SubscriptionStatus;
  startsAt: Date;
  expiresAt: Date;
  updatedAt: Date;
}

export function toSubscriptionRecord(
  doc: StudioSubscriptionDocument,
  now: Date | string = new Date()
): StudioSubscriptionRecord {
  const active = isSubscriptionActive(doc.expiresAt, now);
  return StudioSubscriptionRecordSchema.parse({
    studioId: doc.studioId,
    plan: doc.plan,
    status: active ? 'active' : 'expired',
    startsAt:
      doc.startsAt instanceof Date
        ? doc.startsAt.toISOString()
        : new Date(doc.startsAt).toISOString(),
    expiresAt:
      doc.expiresAt instanceof Date
        ? doc.expiresAt.toISOString()
        : new Date(doc.expiresAt).toISOString(),
    updatedAt:
      doc.updatedAt instanceof Date
        ? doc.updatedAt.toISOString()
        : new Date(doc.updatedAt).toISOString(),
  });
}

export async function getStudioSubscription(
  db: Db,
  studioId: string,
  now?: Date | string
): Promise<StudioSubscriptionRecord | null> {
  const doc = await db
    .collection<StudioSubscriptionDocument>(SUBSCRIPTIONS_COLLECTION)
    .findOne({ studioId }, { projection: { _id: 0 } });
  return doc ? toSubscriptionRecord(doc, now) : null;
}

export async function upsertStudioSubscription(
  db: Db,
  record: StudioSubscriptionRecord
): Promise<StudioSubscriptionRecord> {
  const parsed = StudioSubscriptionRecordSchema.parse(record);
  const now = new Date();
  const startsAt = new Date(parsed.startsAt);
  const expiresAt = new Date(parsed.expiresAt);

  const doc: StudioSubscriptionDocument = {
    studioId: parsed.studioId,
    plan: parsed.plan,
    status: parsed.status,
    startsAt: Number.isNaN(startsAt.getTime()) ? now : startsAt,
    expiresAt: Number.isNaN(expiresAt.getTime()) ? now : expiresAt,
    updatedAt: now,
  };

  await db
    .collection<StudioSubscriptionDocument>(SUBSCRIPTIONS_COLLECTION)
    .updateOne({ studioId: doc.studioId }, { $set: doc }, { upsert: true });

  return toSubscriptionRecord(doc);
}

export async function applySubscriptionRenewal(
  db: Db,
  studioId: string,
  plan: SubscriptionPlanId,
  renewalTimestamp: Date | string = new Date(),
  durationDaysOverride?: number
): Promise<StudioSubscriptionRecord> {
  const current = await getStudioSubscription(db, studioId);
  const result = extendSubscription(
    current?.expiresAt,
    plan,
    renewalTimestamp,
    durationDaysOverride
  );

  const now = new Date();
  const startsAt = current ? new Date(current.startsAt) : new Date(result.previousExpiresAt);
  const expiresAt = new Date(result.newExpiresAt);

  const updatedDoc: StudioSubscriptionDocument = {
    studioId,
    plan,
    status: 'active',
    startsAt,
    expiresAt,
    updatedAt: now,
  };

  await db
    .collection<StudioSubscriptionDocument>(SUBSCRIPTIONS_COLLECTION)
    .updateOne({ studioId }, { $set: updatedDoc }, { upsert: true });

  return toSubscriptionRecord(updatedDoc);
}

export async function isJobEntitledForFulfillment(
  db: Db,
  studioId: string,
  orderId: string,
  sub: StudioSubscriptionRecord | null,
  now: Date | string = new Date()
): Promise<boolean> {
  if (!sub) {
    return false;
  }
  const order = await findOrderById(db, studioId, orderId);
  if (!order || order.paymentStatus !== 'PAID') {
    return false;
  }
  if (isSubscriptionActive(sub.expiresAt, now)) {
    return true;
  }
  const payments = await listPaymentsByOrder(db, studioId, orderId);
  const succeededPayment = payments.find((p) => p.status === 'SUCCEEDED');
  const capturedAt = succeededPayment?.gatewayCapturedAt;
  if (!capturedAt) {
    return false;
  }

  const decision = evaluateOrderFulfillmentEntitlement({
    paymentStatus: order.paymentStatus,
    paymentCapturedAt: capturedAt,
    subscriptionExpiresAt: sub.expiresAt,
  });
  return decision.allowed;
}

export async function checkStudioCheckoutAvailability(
  db: Db,
  studio: {
    id: string;
    status: string;
    isAcceptingOrders?: boolean;
    settings?: { isAcceptingOrders?: boolean };
  },
  now: Date | string = new Date(),
  cachedActivePrinter?: boolean | Promise<boolean>,
  cachedOnlineAgent?: boolean | Promise<boolean>
): Promise<StorefrontCheckoutAvailabilityDecision> {
  const unifiedLiveness =
    cachedActivePrinter === undefined && cachedOnlineAgent === undefined
      ? listStudioPrintersAndAgentLiveness(db, studio.id)
      : undefined;
  const [sub, hasOnlineAgent, hasActivePrinter] = await Promise.all([
    getStudioSubscription(db, studio.id, now),
    unifiedLiveness
      ? unifiedLiveness.then((res) => res.hasOnlineAgent)
      : cachedOnlineAgent !== undefined
        ? cachedOnlineAgent
        : hasOnlineAgentDevice(db, studio.id),
    unifiedLiveness
      ? unifiedLiveness.then((res) => res.printers.some(isPrinterEligible))
      : cachedActivePrinter !== undefined
        ? cachedActivePrinter
        : hasActivePrinterAssigned(db, studio.id),
  ]);
  const hasActiveSubscription = Boolean(sub && isSubscriptionActive(sub.expiresAt, now));

  return evaluateStorefrontCheckoutAvailability({
    studioStatus: studio.status,
    isAcceptingOrders: studio.settings?.isAcceptingOrders ?? studio.isAcceptingOrders ?? true,
    hasActiveSubscription,
    hasOnlineAgent,
    hasActivePrinter,
  });
}
