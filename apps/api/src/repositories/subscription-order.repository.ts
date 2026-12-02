import { Db } from 'mongodb';
import { SubscriptionPlanId } from '@snapprint/contracts';

export const SUBSCRIPTION_ORDERS_COLLECTION = 'subscription_orders';

export interface SubscriptionOrderDocument {
  subscriptionOrderId: string;
  studioId: string;
  plan: SubscriptionPlanId;
  planName?: string;
  durationDays: number;
  amountMinor: number;
  currency: 'INR';
  gatewayOrderId: string;
  gatewayPaymentId?: string;
  status: 'CREATED' | 'PAID' | 'FAILED';
  capturedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export async function createSubscriptionOrder(
  db: Db,
  order: Omit<SubscriptionOrderDocument, 'createdAt' | 'updatedAt'>
): Promise<SubscriptionOrderDocument> {
  const now = new Date();
  const doc: SubscriptionOrderDocument = {
    ...order,
    createdAt: now,
    updatedAt: now,
  };
  await db.collection<SubscriptionOrderDocument>(SUBSCRIPTION_ORDERS_COLLECTION).insertOne(doc);
  return doc;
}

export async function findSubscriptionOrderByGatewayOrderId(
  db: Db,
  gatewayOrderId: string
): Promise<SubscriptionOrderDocument | null> {
  return db
    .collection<SubscriptionOrderDocument>(SUBSCRIPTION_ORDERS_COLLECTION)
    .findOne({ gatewayOrderId }, { projection: { _id: 0 } });
}

export async function updateSubscriptionOrderStatus(
  db: Db,
  gatewayOrderId: string,
  status: 'PAID' | 'FAILED',
  metadata?: { gatewayPaymentId?: string; capturedAt?: Date | string }
): Promise<SubscriptionOrderDocument | null> {
  const now = new Date();
  const updateFields: Record<string, unknown> = { status, updatedAt: now };
  if (metadata?.gatewayPaymentId) {
    updateFields.gatewayPaymentId = metadata.gatewayPaymentId;
  }
  if (metadata?.capturedAt) {
    const d =
      metadata.capturedAt instanceof Date ? metadata.capturedAt : new Date(metadata.capturedAt);
    if (!Number.isNaN(d.getTime())) {
      updateFields.capturedAt = d;
    }
  }

  const filter =
    status === 'PAID' ? { gatewayOrderId, status: { $ne: 'PAID' as const } } : { gatewayOrderId };
  return db
    .collection<SubscriptionOrderDocument>(SUBSCRIPTION_ORDERS_COLLECTION)
    .findOneAndUpdate(
      filter,
      { $set: updateFields },
      { returnDocument: 'after', projection: { _id: 0 } }
    );
}
