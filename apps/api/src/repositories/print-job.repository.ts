import { Db } from 'mongodb';
import {
  OrderPrintJobSummary,
  PaperSize,
  PrintJobPaperSizeMeta,
  PrintJobRecord,
  PrintJobStatus,
  PrintOrientation,
  PrintScaling,
} from '@snapprint/contracts';
import { GeneratedPrintJobDescriptor } from '@snapprint/domain';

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
  paperSizeMeta?: PrintJobPaperSizeMeta;
  sides: 'single' | 'double';
  orientation?: PrintOrientation;
  scaling?: PrintScaling;
  isPrecomposedOutput?: boolean;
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

function optString(val: unknown): string | undefined {
  return typeof val === 'string' && val.trim().length > 0 ? val : undefined;
}

function optNumber(val: unknown): number | undefined {
  return typeof val === 'number' && Number.isFinite(val) ? val : undefined;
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
    deviceId: optString(doc.deviceId),
    colorMode: doc.colorMode,
    paperSize: doc.paperSize,
    ...(doc.paperSizeMeta ? { paperSizeMeta: doc.paperSizeMeta } : {}),
    sides: doc.sides,
    ...(doc.orientation ? { orientation: doc.orientation } : {}),
    ...(doc.scaling ? { scaling: doc.scaling } : {}),
    ...(doc.isPrecomposedOutput ? { isPrecomposedOutput: true } : {}),
    copies: doc.copies,
    filename: doc.filename,
    pageRange: optString(doc.pageRange),
    status: doc.status,
    claimedByDeviceId: optString(doc.claimedByDeviceId),
    pagesPrinted: optNumber(doc.pagesPrinted),
    totalPages: optNumber(doc.totalPages),
    leaseExpiresAt: doc.leaseExpiresAt ? new Date(doc.leaseExpiresAt).toISOString() : undefined,
    errorMessage: optString(doc.errorMessage),
    createdAt: new Date(doc.createdAt).toISOString(),
    completedAt: doc.completedAt ? new Date(doc.completedAt).toISOString() : undefined,
  };
}

function isDuplicateKeyOnlyError(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const e = err as { code?: number; writeErrors?: Array<{ code?: number }> };
  if (Array.isArray(e.writeErrors) && e.writeErrors.length > 0) {
    return e.writeErrors.every((we) => we.code === 11000);
  }
  return e.code === 11000;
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
      ...(j.paperSizeMeta ? { paperSizeMeta: j.paperSizeMeta } : {}),
      sides: j.sides,
      ...(j.orientation ? { orientation: j.orientation } : {}),
      ...(j.scaling ? { scaling: j.scaling } : {}),
      ...(j.isPrecomposedOutput ? { isPrecomposedOutput: true } : {}),
      copies: j.copies,
      filename: j.filename,
      pageRange: j.pageRange,
      status: 'pending',
      createdAt: createdDate,
      updatedAt: createdDate,
    };
  });

  try {
    await db.collection<PrintJobDocument>(PRINT_JOBS_COLLECTION).insertMany(docs, {
      ordered: false,
    });
    return docs;
  } catch (err: unknown) {
    if (isDuplicateKeyOnlyError(err)) {
      return findPrintJobsByOrderId(db, jobs[0]!.orderId, jobs[0]!.studioId);
    }
    throw err;
  }
}

export async function findPendingPrintJobsByStudio(
  db: Db,
  studioId: string,
  limit: number = 20,
  skip: number = 0
): Promise<PrintJobDocument[]> {
  return db
    .collection<PrintJobDocument>(PRINT_JOBS_COLLECTION)
    .find({ studioId, status: 'pending' }, { projection: { _id: 0 } })
    .sort({ createdAt: 1 })
    .skip(skip)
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
  studioId: string
): Promise<PrintJobDocument[]> {
  return db
    .collection<PrintJobDocument>(PRINT_JOBS_COLLECTION)
    .find({ studioId, orderId }, { projection: { _id: 0 } })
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
  const col = db.collection<PrintJobDocument>(PRINT_JOBS_COLLECTION);
  const filter: Record<string, unknown> = { studioId, jobId };
  if (deviceId) {
    filter.claimedByDeviceId = deviceId;
    filter.status = { $in: ['processing', 'stalled'] };
  } else {
    filter.status = { $ne: 'completed' };
  }

  const setPayload: Partial<PrintJobDocument> & Record<string, unknown> = {
    status,
    updatedAt: now,
  };
  if (errorMessage !== undefined) setPayload.errorMessage = errorMessage;
  if (status === 'completed') setPayload.completedAt = now;
  if (progress?.pagesPrinted !== undefined) setPayload.pagesPrinted = progress.pagesPrinted;
  if (progress?.totalPages !== undefined) setPayload.totalPages = progress.totalPages;

  const res = await col.updateOne(filter, { $set: setPayload });
  if (res.modifiedCount > 0) return true;

  if (status === 'completed') {
    const existingFilter: Record<string, unknown> = { studioId, jobId, status: 'completed' };
    if (deviceId) existingFilter.claimedByDeviceId = deviceId;
    const alreadyDone = await col.findOne(existingFilter, { projection: { _id: 0, jobId: 1 } });
    if (alreadyDone) return true;
  }

  return false;
}

export async function summarizePrintJobsForOrder(
  db: Db,
  studioId: string,
  orderId: string
): Promise<OrderPrintJobSummary | undefined> {
  const docs = await db
    .collection<PrintJobDocument>(PRINT_JOBS_COLLECTION)
    .find({ studioId, orderId }, { projection: { _id: 0, status: 1 } })
    .toArray();
  if (docs.length === 0) return undefined;

  const c = { pending: 0, processing: 0, completed: 0, failed: 0, stalled: 0 };
  for (const d of docs) if (d.status in c) c[d.status as keyof typeof c] += 1;
  return {
    totalJobs: docs.length,
    pendingCount: c.pending,
    processingCount: c.processing,
    completedCount: c.completed,
    failedCount: c.failed,
    stalledCount: c.stalled,
  };
}

export * from './print-job-claim.repository.js';
export {
  autoDispatchOrderPrintJobs,
  resetFailedPrintJobsForOrder,
} from './print-job-dispatch.repository.js';
