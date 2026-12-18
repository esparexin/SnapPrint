import { Db } from 'mongodb';
import { OrderRecord, PrintJobPaperSizeMeta } from '@snapprint/contracts';
import {
  createPrintJobsForOrder,
  isOrderPaymentDispatchable,
  OrderItemForPrintRouting,
} from '@snapprint/domain';
import { listCustomPaperSizes } from './custom-paper-size.repository.js';
import {
  findOrderById,
  OrderDocument,
  ORDERS_COLLECTION,
  updateOrderStatus,
} from './order.repository.js';
import { listStudioPrintersWithLiveness } from './printer-liveness.repository.js';
import {
  createPrintJobs,
  findPrintJobsByOrderId,
  PRINT_JOBS_COLLECTION,
  PrintJobDocument,
} from './print-job.repository.js';
import { syncRequeuedJobsDeviceBinding } from './print-job-claim.repository.js';
import {
  filterAndReconcileExpiredDispatchItems,
  toPaperSizeMeta,
} from './print-job-retention.repository.js';

const DISPATCH_LEASE_MS = 30_000;

async function acquireDispatchLease(db: Db, studioId: string, orderId: string): Promise<boolean> {
  const now = new Date();
  const leaseUntil = new Date(now.getTime() + DISPATCH_LEASE_MS);
  const claimed = await db.collection<OrderDocument>(ORDERS_COLLECTION).findOneAndUpdate(
    {
      studioId,
      orderId,
      paymentStatus: 'PAID',
      status: { $in: ['submitted', 'processing'] },
      $or: [{ jobsDispatchLockUntil: { $exists: false } }, { jobsDispatchLockUntil: { $lt: now } }],
    },
    { $set: { jobsDispatchLockUntil: leaseUntil, updatedAt: now } },
    { returnDocument: 'after', projection: { _id: 0, orderId: 1 } }
  );
  return Boolean(claimed);
}

async function releaseDispatchLease(
  db: Db,
  studioId: string,
  orderId: string,
  markDispatchedAt?: Date
): Promise<void> {
  await db.collection<OrderDocument>(ORDERS_COLLECTION).updateOne(
    { studioId, orderId },
    {
      $unset: { jobsDispatchLockUntil: '' },
      $set: {
        updatedAt: new Date(),
        ...(markDispatchedAt ? { jobsDispatchedAt: markDispatchedAt } : {}),
      },
    }
  );
}

function getMissingRoutingItems(
  items: OrderRecord['items'],
  existingJobs: readonly PrintJobDocument[],
  customMetaById: Map<string, PrintJobPaperSizeMeta>
): OrderItemForPrintRouting[] {
  const existingItemIds = new Set(existingJobs.map((j) => j.itemId));
  const missing: OrderItemForPrintRouting[] = [];
  for (let idx = 0; idx < items.length; idx++) {
    const it = items[idx]!;
    const itemId = it.itemId ?? `item_${idx + 1}`;
    if (existingItemIds.has(itemId)) continue;
    const isPrecomposedNUp = Boolean(it.outputHashSha256 && (it.pagesPerSheet ?? 1) > 1);
    missing.push({
      assetId: it.assetId,
      filename: it.filename,
      paperSize: it.paperSize,
      paperSizeMeta: customMetaById.get(it.paperSize),
      colorMode: it.colorMode,
      sides: it.sides,
      orientation: it.orientation,
      scaling: it.scaling,
      isPrecomposedOutput: Boolean(it.smartPaperLayoutHash || isPrecomposedNUp),
      copies: it.copies,
      pageSelection: isPrecomposedNUp ? 'all' : it.pageSelection,
      itemId,
    });
  }
  return missing;
}

async function waitForConcurrentDispatchJobs(
  db: Db,
  studioId: string,
  orderId: string,
  expectedCount: number
): Promise<PrintJobDocument[]> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const lockDoc = await db
      .collection<OrderDocument>(ORDERS_COLLECTION)
      .findOne({ studioId, orderId }, { projection: { _id: 0, jobsDispatchLockUntil: 1 } });
    const jobs = await findPrintJobsByOrderId(db, orderId, studioId);
    if (jobs.length >= expectedCount) return jobs;
    if (!lockDoc?.jobsDispatchLockUntil && attempt > 0) return jobs;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  return findPrintJobsByOrderId(db, orderId, studioId);
}

function isOrderDispatchableState(order: OrderRecord | null): order is OrderRecord {
  if (!order || !isOrderPaymentDispatchable(order.paymentStatus) || !order.items?.length) {
    return false;
  }
  return order.status === 'submitted' || order.status === 'processing';
}

export async function autoDispatchOrderPrintJobs(
  db: Db,
  studioId: string,
  orderId: string
): Promise<PrintJobDocument[]> {
  const order = await findOrderById(db, studioId, orderId);
  if (!isOrderDispatchableState(order)) {
    return [];
  }

  const initialJobs = await findPrintJobsByOrderId(db, orderId, studioId);
  const initialMissing = getMissingRoutingItems(order.items, initialJobs, new Map());
  if (initialMissing.length === 0) {
    await db
      .collection<OrderDocument>(ORDERS_COLLECTION)
      .updateOne(
        { studioId, orderId, jobsDispatchedAt: { $exists: false } },
        { $set: { jobsDispatchedAt: new Date(), updatedAt: new Date() } }
      );
    return initialJobs;
  }

  const acquired = await acquireDispatchLease(db, studioId, orderId);
  if (!acquired) {
    return waitForConcurrentDispatchJobs(db, studioId, orderId, order.items.length);
  }

  let markDispatchedAt: Date | undefined;
  try {
    const [latestOrder, existingJobs, allPrinters, customSizes] = await Promise.all([
      findOrderById(db, studioId, orderId),
      findPrintJobsByOrderId(db, orderId, studioId),
      listStudioPrintersWithLiveness(db, studioId),
      listCustomPaperSizes(db, studioId),
    ]);

    if (!isOrderDispatchableState(latestOrder)) {
      return existingJobs;
    }

    const customMetaById = new Map(
      customSizes.filter((c) => c.isEnabled).map((c) => [c.id, toPaperSizeMeta(c)])
    );
    const missingItems = getMissingRoutingItems(latestOrder.items, existingJobs, customMetaById);
    if (missingItems.length === 0) {
      markDispatchedAt = new Date();
      return existingJobs;
    }

    const activeMissingItems = await filterAndReconcileExpiredDispatchItems(
      db,
      studioId,
      orderId,
      missingItems
    );
    if (activeMissingItems.length === 0) return await findPrintJobsByOrderId(db, orderId, studioId);

    const printers = allPrinters.filter((p) => p.isEnabled !== false);
    if (printers.length === 0) return existingJobs;

    const dispatchResult = createPrintJobsForOrder(
      { orderId: latestOrder.orderId, studioId: latestOrder.studioId, items: activeMissingItems },
      printers
    );
    if (dispatchResult.jobs.length > 0) await createPrintJobs(db, dispatchResult.jobs);

    const finalJobs = await findPrintJobsByOrderId(db, orderId, studioId);
    if (getMissingRoutingItems(latestOrder.items, finalJobs, customMetaById).length === 0) {
      markDispatchedAt = new Date();
    }

    if (finalJobs.length > 0 && latestOrder.status === 'submitted') {
      await updateOrderStatus(db, studioId, orderId, 'processing', {
        eventId: `evt_dispatch_${Date.now()}`,
        fromStatus: 'submitted',
        toStatus: 'processing',
        timestamp: new Date().toISOString(),
        reason: `Auto-dispatched ${dispatchResult.jobs.length} print job(s) to agent spooler queue.`,
      });
    }

    return finalJobs;
  } finally {
    await releaseDispatchLease(db, studioId, orderId, markDispatchedAt).catch(() => {});
  }
}

export async function resetFailedPrintJobsForOrder(
  db: Db,
  studioId: string,
  orderId: string
): Promise<{ resetCount: number; jobs: PrintJobDocument[] }> {
  const order = await findOrderById(db, studioId, orderId);
  if (
    !order ||
    !isOrderPaymentDispatchable(order.paymentStatus) ||
    order.status === 'completed' ||
    order.status === 'cancelled'
  ) {
    return { resetCount: 0, jobs: [] };
  }

  const updateResult = await db.collection<PrintJobDocument>(PRINT_JOBS_COLLECTION).updateMany(
    { studioId, orderId, status: { $in: ['failed', 'stalled'] } },
    {
      $set: { status: 'pending', updatedAt: new Date() },
      $unset: { claimedByDeviceId: '', claimedAt: '', leaseExpiresAt: '', errorMessage: '' },
    }
  );

  let resetCount = updateResult.modifiedCount;
  let jobs = await findPrintJobsByOrderId(db, orderId, studioId);
  if (resetCount > 0) {
    const pendingJobs = jobs.filter((j) => j.status === 'pending');
    await syncRequeuedJobsDeviceBinding(db, studioId, pendingJobs);
    jobs = await findPrintJobsByOrderId(db, orderId, studioId);
  }

  if (
    resetCount === 0 &&
    (!jobs.length || jobs.every((j) => j.status === 'failed' || j.status === 'stalled'))
  ) {
    const dispatched = await autoDispatchOrderPrintJobs(db, studioId, orderId);
    resetCount = dispatched.length;
    jobs = dispatched;
  }

  return { resetCount, jobs };
}
