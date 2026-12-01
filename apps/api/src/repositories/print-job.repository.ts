import { Db } from 'mongodb';
import { PaperSize, PrintJobRecord, PrintJobStatus } from '@snapprint/contracts';
import { createPrintJobsForOrder, GeneratedPrintJobDescriptor } from '@snapprint/domain';
import { findOrderById, updateOrderStatus } from './order.repository.js';
import { listStudioPrintersWithLiveness } from './printer.repository.js';

export const PRINT_JOBS_COLLECTION = 'print_jobs';

export interface PrintJobDocument {
  jobId: string;
  studioId: string;
  orderId: string;
  itemId: string;
  assetId: string;
  targetPrinterId: string;
  printerName: string;
  deviceId?: string;
  colorMode: 'bw' | 'color';
  paperSize: PaperSize;
  sides: 'single' | 'double';
  copies: number;
  filename: string;
  pageRange?: string;
  status: PrintJobStatus;
  claimedByDeviceId?: string;
  claimedAt?: Date;
  leaseExpiresAt?: Date;
  pagesPrinted?: number;
  totalPages?: number;
  errorMessage?: string;
  createdAt: Date;
  updatedAt: Date;
  completedAt?: Date;
}

export function toPrintJobRecord(doc: PrintJobDocument): PrintJobRecord {
  return {
    jobId: doc.jobId,
    studioId: doc.studioId,
    orderId: doc.orderId,
    itemId: doc.itemId,
    assetId: doc.assetId,
    targetPrinterId: doc.targetPrinterId,
    printerName: doc.printerName,
    deviceId: doc.deviceId,
    colorMode: doc.colorMode,
    paperSize: doc.paperSize,
    sides: doc.sides,
    copies: doc.copies,
    filename: doc.filename,
    pageRange: doc.pageRange,
    status: doc.status,
    claimedByDeviceId: doc.claimedByDeviceId,
    pagesPrinted: doc.pagesPrinted,
    totalPages: doc.totalPages,
    leaseExpiresAt: doc.leaseExpiresAt ? new Date(doc.leaseExpiresAt).toISOString() : undefined,
    errorMessage: doc.errorMessage,
    createdAt: new Date(doc.createdAt).toISOString(),
    completedAt: doc.completedAt ? new Date(doc.completedAt).toISOString() : undefined,
  };
}

export async function createPrintJobs(
  db: Db,
  jobs: GeneratedPrintJobDescriptor[]
): Promise<PrintJobDocument[]> {
  if (jobs.length === 0) return [];

  const docs: PrintJobDocument[] = jobs.map((j) => {
    const createdDate = new Date(j.createdAt);
    return {
      jobId: j.jobId,
      studioId: j.studioId,
      orderId: j.orderId,
      itemId: j.itemId,
      assetId: j.assetId,
      targetPrinterId: j.targetPrinterId,
      printerName: j.printerName,
      deviceId: j.deviceId,
      colorMode: j.colorMode,
      paperSize: j.paperSize,
      sides: j.sides,
      copies: j.copies,
      filename: j.filename,
      pageRange: j.pageRange,
      status: 'pending',
      createdAt: createdDate,
      updatedAt: createdDate,
    };
  });

  await db.collection<PrintJobDocument>(PRINT_JOBS_COLLECTION).insertMany(docs);
  return docs;
}

export async function findPendingPrintJobsByStudio(
  db: Db,
  studioId: string,
  limit: number = 20
): Promise<PrintJobDocument[]> {
  return db
    .collection<PrintJobDocument>(PRINT_JOBS_COLLECTION)
    .find({ studioId, status: 'pending' })
    .sort({ createdAt: 1 })
    .limit(limit)
    .toArray();
}

export async function findPrintJobById(
  db: Db,
  studioId: string,
  jobId: string
): Promise<PrintJobDocument | null> {
  return db
    .collection<PrintJobDocument>(PRINT_JOBS_COLLECTION)
    .findOne({ studioId, jobId }, { projection: { _id: 0 } });
}

export async function findPrintJobsByOrderId(
  db: Db,
  orderId: string,
  studioId?: string
): Promise<PrintJobDocument[]> {
  const filter: Record<string, unknown> = { orderId };
  if (studioId) filter.studioId = studioId;
  return db
    .collection<PrintJobDocument>(PRINT_JOBS_COLLECTION)
    .find(filter, { projection: { _id: 0 } })
    .sort({ createdAt: 1 })
    .toArray();
}

export async function updatePrintJobStatus(
  db: Db,
  studioId: string,
  jobId: string,
  status: PrintJobStatus,
  errorMessage?: string,
  deviceId?: string,
  progress?: { pagesPrinted?: number; totalPages?: number }
): Promise<boolean> {
  const now = new Date();
  const filter: Record<string, unknown> = { studioId, jobId };
  if (deviceId) {
    filter.$or = [{ claimedByDeviceId: deviceId }, { claimedByDeviceId: { $exists: false } }];
  }
  const setPayload: Partial<PrintJobDocument> & Record<string, unknown> = {
    status,
    updatedAt: now,
  };
  if (errorMessage !== undefined) setPayload.errorMessage = errorMessage;
  if (status === 'completed') setPayload.completedAt = now;
  if (progress?.pagesPrinted !== undefined) setPayload.pagesPrinted = progress.pagesPrinted;
  if (progress?.totalPages !== undefined) setPayload.totalPages = progress.totalPages;

  const res = await db
    .collection<PrintJobDocument>(PRINT_JOBS_COLLECTION)
    .updateOne(filter, { $set: setPayload });

  return res.modifiedCount > 0;
}

export * from './print-job-claim.repository.js';

export async function autoDispatchOrderPrintJobs(
  db: Db,
  studioId: string,
  orderId: string
): Promise<PrintJobDocument[]> {
  const existingJobs = await findPrintJobsByOrderId(db, orderId);
  if (existingJobs.length > 0) {
    return existingJobs;
  }

  const order = await findOrderById(db, studioId, orderId);
  if (!order || !order.items || order.items.length === 0) {
    return [];
  }

  const allPrinters = await listStudioPrintersWithLiveness(db, studioId);
  const printers = allPrinters.filter((p) => p.isEnabled !== false);
  if (printers.length === 0) {
    return [];
  }

  const routingOrder = {
    orderId: order.orderId,
    studioId: order.studioId,
    items: order.items.map((it, idx) => ({
      assetId: it.assetId,
      filename: it.filename,
      paperSize: it.paperSize,
      colorMode: it.colorMode,
      sides: it.sides,
      copies: it.copies,
      pageSelection: it.pageSelection,
      itemId: `item_${idx + 1}`,
    })),
  };

  const dispatchResult = createPrintJobsForOrder(routingOrder, printers);
  if (!dispatchResult.success || dispatchResult.jobs.length === 0) {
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
}

export async function resetFailedPrintJobsForOrder(
  db: Db,
  studioId: string,
  orderId: string
): Promise<{ resetCount: number; jobs: PrintJobDocument[] }> {
  const now = new Date();
  const updateResult = await db.collection<PrintJobDocument>(PRINT_JOBS_COLLECTION).updateMany(
    { studioId, orderId, status: 'failed' },
    {
      $set: { status: 'pending', updatedAt: now },
      $unset: { claimedByDeviceId: '', claimedAt: '', leaseExpiresAt: '', errorMessage: '' },
    }
  );

  let resetCount = updateResult.modifiedCount;
  let jobs = await findPrintJobsByOrderId(db, orderId);

  if (resetCount === 0 && (!jobs.length || jobs.every((j) => j.status === 'failed'))) {
    const dispatched = await autoDispatchOrderPrintJobs(db, studioId, orderId);
    resetCount = dispatched.length;
    jobs = dispatched;
  }

  return { resetCount, jobs };
}
