import { Db } from 'mongodb';
import { CustomPaperSize, PrintJobPaperSizeMeta } from '@snapprint/contracts';
import { createPrintJobsForOrder } from '@snapprint/domain';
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

async function claimOrderPrintDispatch(
  db: Db,
  studioId: string,
  orderId: string
): Promise<boolean> {
  const now = new Date();
  const claimed = await db
    .collection<OrderDocument>(ORDERS_COLLECTION)
    .findOneAndUpdate(
      { studioId, orderId, paymentStatus: 'PAID', jobsDispatchedAt: { $exists: false } },
      { $set: { jobsDispatchedAt: now, updatedAt: now } },
      { returnDocument: 'after', projection: { _id: 0, orderId: 1 } }
    );
  return Boolean(claimed);
}

async function releaseOrderPrintDispatchClaim(
  db: Db,
  studioId: string,
  orderId: string
): Promise<void> {
  await db
    .collection<OrderDocument>(ORDERS_COLLECTION)
    .updateOne(
      { studioId, orderId },
      { $unset: { jobsDispatchedAt: '' }, $set: { updatedAt: new Date() } }
    );
}

function toPaperSizeMeta(c: CustomPaperSize): PrintJobPaperSizeMeta {
  const factor = c.unit === 'in' ? 25.4 : c.unit === 'cm' ? 10 : 1;
  return {
    name: c.name,
    widthMm: Number((c.width * factor).toFixed(2)),
    heightMm: Number((c.height * factor).toFixed(2)),
  };
}

async function waitForConcurrentDispatchJobs(
  db: Db,
  studioId: string,
  orderId: string
): Promise<PrintJobDocument[]> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const jobs = await findPrintJobsByOrderId(db, orderId, studioId);
    if (jobs.length > 0) return jobs;
    await new Promise((resolve) => setTimeout(resolve, 15));
  }
  return findPrintJobsByOrderId(db, orderId, studioId);
}

export async function autoDispatchOrderPrintJobs(
  db: Db,
  studioId: string,
  orderId: string
): Promise<PrintJobDocument[]> {
  const existingJobs = await findPrintJobsByOrderId(db, orderId, studioId);
  if (existingJobs.length > 0) {
    return existingJobs;
  }

  const claimed = await claimOrderPrintDispatch(db, studioId, orderId);
  if (!claimed) {
    return waitForConcurrentDispatchJobs(db, studioId, orderId);
  }

  try {
    const order = await findOrderById(db, studioId, orderId);
    if (!order || (order.paymentStatus ?? 'UNPAID') !== 'PAID' || !order.items?.length) {
      await releaseOrderPrintDispatchClaim(db, studioId, orderId);
      return [];
    }

    const [allPrinters, customSizes] = await Promise.all([
      listStudioPrintersWithLiveness(db, studioId),
      listCustomPaperSizes(db, studioId),
    ]);
    const printers = allPrinters.filter((p) => p.isEnabled !== false);
    if (printers.length === 0) {
      await releaseOrderPrintDispatchClaim(db, studioId, orderId);
      return [];
    }

    const customMetaById = new Map(
      customSizes.filter((c) => c.isEnabled).map((c) => [c.id, toPaperSizeMeta(c)])
    );

    const routingOrder = {
      orderId: order.orderId,
      studioId: order.studioId,
      items: order.items.map((it, idx) => ({
        assetId: it.assetId,
        filename: it.filename,
        paperSize: it.paperSize,
        paperSizeMeta: customMetaById.get(it.paperSize),
        colorMode: it.colorMode,
        sides: it.sides,
        copies: it.copies,
        pageSelection: it.pageSelection,
        itemId: `item_${idx + 1}`,
      })),
    };

    const dispatchResult = createPrintJobsForOrder(routingOrder, printers);
    if (!dispatchResult.success || dispatchResult.jobs.length === 0) {
      await releaseOrderPrintDispatchClaim(db, studioId, orderId);
      return [];
    }

    const created = await createPrintJobs(db, dispatchResult.jobs);

    if (order.status === 'submitted') {
      await updateOrderStatus(db, studioId, orderId, 'processing', {
        eventId: `evt_dispatch_${Date.now()}`,
        fromStatus: 'submitted',
        toStatus: 'processing',
        timestamp: new Date().toISOString(),
        reason: `Auto-dispatched ${created.length} print job(s) to agent spooler queue.`,
      });
    }

    return created;
  } catch (err) {
    await releaseOrderPrintDispatchClaim(db, studioId, orderId).catch(() => {});
    throw err;
  }
}

export async function resetFailedPrintJobsForOrder(
  db: Db,
  studioId: string,
  orderId: string
): Promise<{ resetCount: number; jobs: PrintJobDocument[] }> {
  const now = new Date();
  const updateResult = await db.collection<PrintJobDocument>(PRINT_JOBS_COLLECTION).updateMany(
    { studioId, orderId, status: { $in: ['failed', 'stalled'] } },
    {
      $set: { status: 'pending', updatedAt: now },
      $unset: { claimedByDeviceId: '', claimedAt: '', leaseExpiresAt: '', errorMessage: '' },
    }
  );

  let resetCount = updateResult.modifiedCount;
  let jobs = await findPrintJobsByOrderId(db, orderId);

  if (
    resetCount === 0 &&
    (!jobs.length || jobs.every((j) => j.status === 'failed' || j.status === 'stalled'))
  ) {
    const order = await findOrderById(db, studioId, orderId);
    if (order && (order.paymentStatus ?? 'UNPAID') === 'PAID') {
      const dispatched = await autoDispatchOrderPrintJobs(db, studioId, orderId);
      resetCount = dispatched.length;
      jobs = dispatched;
    }
  }

  return { resetCount, jobs };
}
