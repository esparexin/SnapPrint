import { Db } from 'mongodb';
import {
  OrderAuditEvent,
  OrderPaymentStatus,
  OrderQueueFilter,
  OrderRecord,
  OrderRecordInput,
  OrderRecordSchema,
  OrderStatus,
  PricingTierBreakdown,
  SmartPaperLayoutSnapshot,
} from '@snapprint/contracts';
import { OPEN_ORDER_STATUSES } from '@snapprint/domain';
import { sanitizeOrderDocument } from './order-sanitizer.js';

export const ORDERS_COLLECTION = 'orders';

export interface OrderDocument {
  orderId: string;
  orderNumber: string;
  studioId: string;
  sessionId: string;
  idempotencyKey: string;
  submissionFingerprint?: string;
  customerName?: string;
  customerPhone?: string;
  notes?: string;
  items: unknown[];
  totalSheets: number;
  totalAmountMinor: number;
  currency: 'INR';
  status: OrderStatus;
  paidAmountMinor?: number;
  paymentStatus?: OrderPaymentStatus;
  pricingBreakdown?: PricingTierBreakdown[];
  smartPaperLayout?: SmartPaperLayoutSnapshot;
  jobsDispatchedAt?: Date;
  jobsDispatchLockUntil?: Date;
  counterPaymentLockUntil?: Date;
  events?: unknown[];
  createdAt: Date;
  updatedAt: Date;
}

export function toOrderContract(doc: OrderDocument): OrderRecord {
  return sanitizeOrderDocument(doc);
}

export async function createOrderRecord(
  db: Db,
  order: OrderRecordInput,
  submissionFingerprint?: string
): Promise<OrderRecord> {
  const parsed = OrderRecordSchema.parse(order);
  const createdDate = new Date(parsed.createdAt);
  const updatedDate = new Date(parsed.updatedAt);

  const doc: OrderDocument = {
    orderId: parsed.orderId,
    orderNumber: parsed.orderNumber,
    studioId: parsed.studioId,
    sessionId: parsed.sessionId,
    idempotencyKey: parsed.idempotencyKey,
    ...(submissionFingerprint ? { submissionFingerprint } : {}),
    customerName: parsed.customerName,
    customerPhone: parsed.customerPhone,
    notes: parsed.notes,
    items: parsed.items,
    totalSheets: parsed.totalSheets,
    totalAmountMinor: parsed.totalAmountMinor,
    currency: parsed.currency,
    status: parsed.status,
    paidAmountMinor: parsed.paidAmountMinor ?? 0,
    paymentStatus: parsed.paymentStatus ?? 'UNPAID',
    ...(parsed.pricingBreakdown ? { pricingBreakdown: parsed.pricingBreakdown } : {}),
    smartPaperLayout: parsed.smartPaperLayout,
    events: parsed.events ?? [],
    createdAt: Number.isNaN(createdDate.getTime()) ? new Date() : createdDate,
    updatedAt: Number.isNaN(updatedDate.getTime()) ? new Date() : updatedDate,
  };

  await db.collection<OrderDocument>(ORDERS_COLLECTION).insertOne(doc);
  return toOrderContract(doc);
}

export async function findOrderByStudioAndIdempotency(
  db: Db,
  studioId: string,
  idempotencyKey: string
): Promise<OrderRecord | null> {
  return (await findOrderSubmission(db, studioId, idempotencyKey))?.order ?? null;
}

export async function findOrderSubmission(db: Db, studioId: string, idempotencyKey: string) {
  const doc = await db
    .collection<OrderDocument>(ORDERS_COLLECTION)
    .findOne({ studioId, idempotencyKey }, { projection: { _id: 0 } });
  return doc ? { order: toOrderContract(doc), fingerprint: doc.submissionFingerprint } : null;
}

export async function findOrderById(
  db: Db,
  studioId: string,
  orderId: string
): Promise<OrderRecord | null> {
  const doc = await db
    .collection<OrderDocument>(ORDERS_COLLECTION)
    .findOne({ studioId, orderId }, { projection: { _id: 0 } });
  return doc ? toOrderContract(doc) : null;
}

export async function findOrderBySessionAndId(
  db: Db,
  studioId: string,
  sessionId: string,
  orderId: string
): Promise<OrderRecord | null> {
  const doc = await db
    .collection<OrderDocument>(ORDERS_COLLECTION)
    .findOne({ studioId, sessionId, orderId }, { projection: { _id: 0 } });
  return doc ? toOrderContract(doc) : null;
}

function resolveStatusMongoFilter(status?: OrderQueueFilter): unknown {
  if (!status) return undefined;
  return status === 'open' ? { $in: OPEN_ORDER_STATUSES } : status;
}

export interface ListOrdersOptions {
  status?: OrderQueueFilter;
  limit?: number;
  skip?: number;
}

export async function countOrdersByStudio(
  db: Db,
  studioId: string,
  status?: OrderQueueFilter
): Promise<number> {
  const filter: Record<string, unknown> = { studioId };
  const statusFilter = resolveStatusMongoFilter(status);
  if (statusFilter) filter.status = statusFilter;
  return db.collection(ORDERS_COLLECTION).countDocuments(filter);
}

export async function listOrdersByStudio(
  db: Db,
  studioId: string,
  opts?: ListOrdersOptions | number
): Promise<OrderRecord[]> {
  const limit = typeof opts === 'number' ? opts : (opts?.limit ?? 50);
  const skip = typeof opts === 'object' ? (opts?.skip ?? 0) : 0;
  const filter: Record<string, unknown> = { studioId };
  if (typeof opts === 'object' && opts?.status) {
    filter.status = resolveStatusMongoFilter(opts.status);
  }

  const cursor = db
    .collection<OrderDocument>(ORDERS_COLLECTION)
    .find(filter, { projection: { _id: 0 } })
    .sort({ createdAt: -1 });

  if (skip > 0) cursor.skip(skip);
  const docs = await cursor.limit(Math.min(limit, 100)).toArray();

  const results: OrderRecord[] = [];
  for (const doc of docs) {
    try {
      results.push(toOrderContract(doc));
    } catch {
      // Gracefully omit corrupt unparseable documents so one corrupt doc never crashes the queue
    }
  }
  return results;
}

export async function updateOrderStatus(
  db: Db,
  studioId: string,
  orderId: string,
  status: OrderStatus,
  event?: OrderAuditEvent
): Promise<OrderRecord | null> {
  const now = new Date();
  const updateOps: { $set: Record<string, unknown>; $push?: Record<string, unknown> } = {
    $set: { status, updatedAt: now },
  };
  if (event) {
    updateOps.$push = { events: event };
  }

  const result = await db
    .collection<OrderDocument>(ORDERS_COLLECTION)
    .findOneAndUpdate({ studioId, orderId }, updateOps, {
      returnDocument: 'after',
      projection: { _id: 0 },
    });
  return result ? toOrderContract(result) : null;
}

export async function updateOrderPaymentSummary(
  db: Db,
  studioId: string,
  orderId: string,
  paidAmountMinor: number,
  paymentStatus: OrderPaymentStatus
): Promise<OrderRecord | null> {
  const now = new Date();
  const result = await db
    .collection<OrderDocument>(ORDERS_COLLECTION)
    .findOneAndUpdate(
      { studioId, orderId },
      { $set: { paidAmountMinor, paymentStatus, updatedAt: now } },
      { returnDocument: 'after', projection: { _id: 0 } }
    );
  return result ? toOrderContract(result) : null;
}

export async function markOrderDocumentDeleted(
  db: Db,
  studioId: string,
  orderId: string,
  assetId: string,
  event: OrderAuditEvent
): Promise<OrderRecord | null> {
  const now = new Date();
  const existing = await findOrderById(db, studioId, orderId);
  if (!existing) return null;

  const updatedItems = existing.items.map((item) =>
    item.assetId === assetId ? { ...item, isDeleted: true, deletedAt: now.toISOString() } : item
  );

  const result = await db.collection<OrderDocument>(ORDERS_COLLECTION).findOneAndUpdate(
    { studioId, orderId },
    {
      $set: {
        items: updatedItems,
        updatedAt: now,
      },
      $push: { events: event },
    },
    { returnDocument: 'after', projection: { _id: 0 } }
  );
  return result ? toOrderContract(result) : null;
}
