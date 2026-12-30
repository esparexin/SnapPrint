import { Db } from 'mongodb';
import {
  AdminStudioJobsReportResponse,
  AdminStudioJobsReportResponseSchema,
  AdminStudioOrdersReportResponse,
  AdminStudioOrdersReportResponseSchema,
} from '@snapprint/contracts';
import { ORDERS_COLLECTION, OrderDocument, toOrderContract } from './order.repository.js';
import {
  PRINT_JOBS_COLLECTION,
  PrintJobDocument,
  toPrintJobRecord,
} from './print-job.repository.js';

export interface JobAggRow {
  _id: {
    status?: string;
    colorMode?: string;
    sides?: string;
    targetPrinterId?: string;
    printerName?: string;
    paperSize?: string;
  };
  jobsCount: number;
  pagesCount: number;
  copiesCount: number;
}

export function reduceJobAggRows(jobRows: readonly JobAggRow[]) {
  const jobs = { total: 0, completed: 0, failed: 0, pending: 0, processing: 0, stalled: 0 };
  const pages = {
    totalPagesPrinted: 0,
    totalSheets: 0,
    bwPages: 0,
    colorPages: 0,
    singleSidedPages: 0,
    duplexSheets: 0,
    bwJobs: 0,
    colorJobs: 0,
    singleSidedJobs: 0,
    duplexJobs: 0,
  };
  const printerMap = new Map<
    string,
    {
      printerId: string;
      printerName: string;
      jobsCount: number;
      completedJobsCount: number;
      pagesPrinted: number;
      bwJobs: number;
      colorJobs: number;
    }
  >();

  for (const row of jobRows) {
    const st = row._id.status || 'pending';
    const cnt = row.jobsCount || 0;
    const pgs = row.pagesCount || 0;
    const isColor = row._id.colorMode === 'color';
    const isDuplex = row._id.sides === 'double';

    jobs.total += cnt;
    if (st === 'completed') jobs.completed += cnt;
    else if (st === 'failed') jobs.failed += cnt;
    else if (st === 'pending') jobs.pending += cnt;
    else if (st === 'processing') jobs.processing += cnt;
    else if (st === 'stalled') jobs.stalled += cnt;

    if (st === 'completed') {
      pages.totalPagesPrinted += pgs;
      const sheets = isDuplex ? Math.ceil(pgs / 2) : pgs;
      pages.totalSheets += sheets;
      if (isColor) {
        pages.colorPages += pgs;
        pages.colorJobs += cnt;
      } else {
        pages.bwPages += pgs;
        pages.bwJobs += cnt;
      }
      if (isDuplex) {
        pages.duplexSheets += sheets;
        pages.duplexJobs += cnt;
      } else {
        pages.singleSidedPages += pgs;
        pages.singleSidedJobs += cnt;
      }
    }

    const pId = row._id.targetPrinterId || 'unassigned';
    const pName =
      row._id.printerName || (row._id.targetPrinterId ? 'Unknown Printer' : 'Unassigned Printer');
    const pEntry = printerMap.get(pId) || {
      printerId: pId,
      printerName: pName,
      jobsCount: 0,
      completedJobsCount: 0,
      pagesPrinted: 0,
      bwJobs: 0,
      colorJobs: 0,
    };
    pEntry.jobsCount += cnt;
    if (st === 'completed') {
      pEntry.completedJobsCount += cnt;
      pEntry.pagesPrinted += pgs;
    }
    if (isColor) pEntry.colorJobs += cnt;
    else pEntry.bwJobs += cnt;
    printerMap.set(pId, pEntry);
  }

  return { jobs, pages, byPrinter: Array.from(printerMap.values()) };
}

export async function listAdminStudioOrders(
  db: Db,
  studioId: string,
  opts: { status?: string; search?: string; limit?: number; skip?: number }
): Promise<AdminStudioOrdersReportResponse> {
  const filter: Record<string, unknown> = { studioId };
  if (opts.status && opts.status !== 'all') filter.status = opts.status;
  if (opts.search?.trim()) {
    const escaped = opts.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = { $regex: escaped, $options: 'i' };
    filter.$or = [{ orderNumber: regex }, { 'items.filename': regex }];
  }
  const limit = Math.min(Math.max(1, opts.limit ?? 20), 100);
  const skip = Math.max(0, opts.skip ?? 0);

  const [docs, total] = await Promise.all([
    db
      .collection<OrderDocument>(ORDERS_COLLECTION)
      .find(filter, { projection: { _id: 0 } })
      .sort({ createdAt: -1, orderId: 1 })
      .skip(skip)
      .limit(limit)
      .toArray(),
    db.collection(ORDERS_COLLECTION).countDocuments(filter),
  ]);

  const orders: AdminStudioOrdersReportResponse['orders'] = [];
  for (const doc of docs) {
    try {
      orders.push(toOrderContract(doc));
    } catch {
      /* skip corrupt record */
    }
  }
  return AdminStudioOrdersReportResponseSchema.parse({ orders, total });
}

export async function listAdminStudioPrintJobs(
  db: Db,
  studioId: string,
  opts: { printerId?: string; status?: string; search?: string; limit?: number; skip?: number }
): Promise<AdminStudioJobsReportResponse> {
  const filter: Record<string, unknown> = { studioId };
  if (opts.printerId && opts.printerId !== 'all') filter.targetPrinterId = opts.printerId;
  if (opts.status && opts.status !== 'all') filter.status = opts.status;
  if (opts.search?.trim()) {
    const escaped = opts.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = { $regex: escaped, $options: 'i' };
    filter.$or = [{ filename: regex }, { printerName: regex }];
  }
  const limit = Math.min(Math.max(1, opts.limit ?? 20), 100);
  const skip = Math.max(0, opts.skip ?? 0);

  const [docs, total] = await Promise.all([
    db
      .collection<PrintJobDocument>(PRINT_JOBS_COLLECTION)
      .find(filter, { projection: { _id: 0 } })
      .sort({ createdAt: -1, jobId: 1 })
      .skip(skip)
      .limit(limit)
      .toArray(),
    db.collection(PRINT_JOBS_COLLECTION).countDocuments(filter),
  ]);

  return AdminStudioJobsReportResponseSchema.parse({ jobs: docs.map(toPrintJobRecord), total });
}
