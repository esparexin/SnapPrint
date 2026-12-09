import { Db } from 'mongodb';
import { findOrderById, OrderDocument, ORDERS_COLLECTION } from './order.repository.js';

const COUNTER_PAYMENT_LEASE_MS = 15_000;

export async function acquireCounterPaymentLease(
  db: Db,
  studioId: string,
  orderId: string
): Promise<boolean> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const now = new Date();
    const leaseUntil = new Date(now.getTime() + COUNTER_PAYMENT_LEASE_MS);
    const claimed = await db.collection<OrderDocument>(ORDERS_COLLECTION).findOneAndUpdate(
      {
        studioId,
        orderId,
        $or: [
          { counterPaymentLockUntil: { $exists: false } },
          { counterPaymentLockUntil: { $lt: now } },
        ],
      },
      { $set: { counterPaymentLockUntil: leaseUntil, updatedAt: now } },
      { returnDocument: 'after', projection: { _id: 0, orderId: 1 } }
    );
    if (claimed) return true;
    const existing = await findOrderById(db, studioId, orderId);
    if (!existing) return false;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  return false;
}

export async function releaseCounterPaymentLease(
  db: Db,
  studioId: string,
  orderId: string
): Promise<void> {
  await db
    .collection<OrderDocument>(ORDERS_COLLECTION)
    .updateOne(
      { studioId, orderId },
      { $unset: { counterPaymentLockUntil: '' }, $set: { updatedAt: new Date() } }
    );
}
