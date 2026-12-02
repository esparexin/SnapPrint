import { Db } from 'mongodb';
import {
  PaperSize,
  PrintJobPaperSizeMeta,
  PrintJobRecord,
  PrintJobStatus,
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
    ...(doc.paperSizeMeta ? { paperSizeMeta: doc.paperSizeMeta } : {}),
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
      ...(j.paperSizeMeta ? { paperSizeMeta: j.paperSizeMeta } : {}),
      sides: j.sides,
      copies: j.copies,
      filename: j.filename,
      pageRange: j.pageRange,
      status: 'pending',
      createdAt: createdDate,
      updatedAt: createdDate,
    };
  });

  try {
    await db.collection<PrintJobDocument>(PRINT_JOBS_COLLECTION).insertMany(docs);
    return docs;
  } catch (err: unknown) {
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code: number }).code === 11000
    ) {
      return findPrintJobsByOrderId(db, jobs[0]!.orderId, jobs[0]!.studioId);
    }
    throw err;
  }
}

export async function findPendingPrintJobsByStudio(
  db: Db,
  studioId: string,
  limit: number = 20
): Promise<PrintJobDocument[]> {
  return db
    .collection<PrintJobDocument>(PRINT_JOBS_COLLECTION)
    .find({ studioId, status: 'pending' }, { projection: { _id: 0 } })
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
export {
  autoDispatchOrderPrintJobs,
  resetFailedPrintJobsForOrder,
} from './print-job-dispatch.repository.js';
