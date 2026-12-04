import { Db } from 'mongodb';
import {
  AgentQueueOrderAlert,
  AgentQueueResponse,
  ORDER_AUDIT_ACTIONS,
  OrderPrintJobSummary,
  PrintQueueJobItem,
  StudioPrintJobsFilter,
} from '@snapprint/contracts';
import { hasOrderUnpaidPrintOverride } from '@snapprint/domain';
import { ORDERS_COLLECTION, OrderDocument } from './order.repository.js';
import {
  PRINT_JOBS_COLLECTION,
  PrintJobDocument,
  toPrintJobRecord,
} from './print-job.repository.js';
import { autoDispatchOrderPrintJobs } from './print-job-dispatch.repository.js';
import { emitStudioEvent } from '../studio-events.js';
import { notifyStudioPendingJobs } from '../studio-job-wakeup.js';

const ACTIVE_JOB_STATUSES = ['pending', 'processing', 'stalled', 'failed'] as const;

type OrderQueueMeta = Pick<
  OrderDocument,
  'orderId' | 'orderNumber' | 'customerName' | 'paymentStatus' | 'status'
>;

function resolveJobStatusFilter(status?: StudioPrintJobsFilter): Record<string, unknown> {
  if (!status || status === 'all') return {};
  if (status === 'active') return { status: { $in: [...ACTIVE_JOB_STATUSES] } };
  return { status };
}

function toIso(val?: Date | string): string {
  if (val instanceof Date && !Number.isNaN(val.getTime())) return val.toISOString();
  if (typeof val === 'string' && !Number.isNaN(Date.parse(val))) return new Date(val).toISOString();
  return new Date().toISOString();
}

function buildOrderFilenameSummary(items: unknown[]): string {
  if (!Array.isArray(items) || items.length === 0) return 'Document';
  const first = items[0] as { filename?: unknown } | undefined;
  const firstName =
    typeof first?.filename === 'string' && first.filename.trim()
      ? first.filename.trim()
      : 'Document';
  return items.length > 1 ? `${firstName} (+${items.length - 1} more)` : firstName;
}

async function loadOrderMetaMap(
  db: Db,
  studioId: string,
  orderIds: string[]
): Promise<Map<string, OrderQueueMeta>> {
  const map = new Map<string, OrderQueueMeta>();
  if (orderIds.length === 0) return map;

  const docs = await db
    .collection<OrderDocument>(ORDERS_COLLECTION)
    .find(
      { studioId, orderId: { $in: orderIds } },
      {
        projection: {
          _id: 0,
          orderId: 1,
          orderNumber: 1,
          customerName: 1,
          paymentStatus: 1,
          status: 1,
        },
      }
    )
    .toArray();
  for (const doc of docs) map.set(doc.orderId, doc);
  return map;
}

function enrichJobDoc(
  doc: PrintJobDocument,
  orderMap: Map<string, OrderQueueMeta>
): PrintQueueJobItem {
  const base = toPrintJobRecord(doc);
  const ord = orderMap.get(doc.orderId);
  return {
    ...base,
    orderNumber: ord?.orderNumber ?? doc.orderId.slice(0, 10).toUpperCase(),
    customerName: ord?.customerName || undefined,
    paymentStatus: ord?.paymentStatus ?? 'UNPAID',
    orderStatus: ord?.status ?? 'processing',
    updatedAt: toIso(doc.updatedAt ?? doc.createdAt),
  };
}

export async function listEnrichedPrintJobsByStudio(
  db: Db,
  studioId: string,
  options: { status?: StudioPrintJobsFilter; limit?: number; skip?: number } = {}
): Promise<{ jobs: PrintQueueJobItem[]; totalCount: number; limit: number; skip: number }> {
  const limit = Math.min(Math.max(1, options.limit ?? 25), 100);
  const skip = Math.max(0, options.skip ?? 0);
  const filter: Record<string, unknown> = { studioId, ...resolveJobStatusFilter(options.status) };
  const col = db.collection<PrintJobDocument>(PRINT_JOBS_COLLECTION);
  const cursor = col.find(filter, { projection: { _id: 0 } }).sort({ createdAt: -1 });
  if (skip > 0) cursor.skip(skip);

  const [docs, totalCount] = await Promise.all([
    cursor.limit(limit).toArray(),
    col.countDocuments(filter),
  ]);
  const orderMap = await loadOrderMetaMap(
    db,
    studioId,
    Array.from(new Set(docs.map((d) => d.orderId)))
  );
  return { jobs: docs.map((d) => enrichJobDoc(d, orderMap)), totalCount, limit, skip };
}

export async function getAgentQueueSnapshot(db: Db, studioId: string): Promise<AgentQueueResponse> {
  const jobCol = db.collection<PrintJobDocument>(PRINT_JOBS_COLLECTION);
  const orderCol = db.collection<OrderDocument>(ORDERS_COLLECTION);

  const [activeJobs, recentOrdersDocs, activePrintCount, unpaidOrderCount] = await Promise.all([
    jobCol
      .find({ studioId, status: { $in: [...ACTIVE_JOB_STATUSES] } }, { projection: { _id: 0 } })
      .sort({ createdAt: -1 })
      .limit(30)
      .toArray(),
    orderCol
      .find(
        { studioId, status: { $in: ['submitted', 'processing', 'ready'] } },
        {
          projection: {
            _id: 0,
            orderId: 1,
            orderNumber: 1,
            customerName: 1,
            totalAmountMinor: 1,
            paymentStatus: 1,
            status: 1,
            items: 1,
            createdAt: 1,
          },
        }
      )
      .sort({ createdAt: -1 })
      .limit(25)
      .toArray(),
    jobCol.countDocuments({ studioId, status: { $in: ['pending', 'processing'] } }),
    orderCol.countDocuments({
      studioId,
      status: { $in: ['submitted', 'processing'] },
      paymentStatus: { $in: ['UNPAID', 'PARTIALLY_PAID'] },
    }),
  ]);

  const orderIds = Array.from(new Set(activeJobs.map((j) => j.orderId)));
  const orderMap = await loadOrderMetaMap(db, studioId, orderIds);

  const recentOrders: AgentQueueOrderAlert[] = recentOrdersDocs.map((o) => ({
    orderId: o.orderId,
    orderNumber: o.orderNumber,
    customerName: o.customerName || undefined,
    totalAmountMinor: o.totalAmountMinor,
    paymentStatus: o.paymentStatus ?? 'UNPAID',
    status: o.status,
    filenameSummary: buildOrderFilenameSummary(o.items),
    createdAt: toIso(o.createdAt),
  }));

  return {
    jobs: activeJobs.map((j) => enrichJobDoc(j, orderMap)),
    recentOrders,
    summary: { activePrintCount, unpaidOrderCount },
    serverTime: new Date().toISOString(),
  };
}

export async function dispatchWaitingPaidOrders(db: Db, studioId: string): Promise<number> {
  const waiting = await db
    .collection<OrderDocument>(ORDERS_COLLECTION)
    .find(
      {
        studioId,
        jobsDispatchedAt: { $exists: false },
        $or: [
          { status: 'submitted', paymentStatus: 'PAID' },
          {
            status: 'processing',
            $or: [
              { paymentStatus: 'PAID' },
              { 'events.action': ORDER_AUDIT_ACTIONS.UNPAID_PRINT_OVERRIDE },
            ],
          },
        ],
      },
      { projection: { _id: 0, orderId: 1, paymentStatus: 1, 'events.action': 1 } }
    )
    .sort({ createdAt: 1 })
    .limit(20)
    .toArray();

  let dispatchedOrders = 0;
  for (const ord of waiting) {
    const allowUnpaidOverride =
      ord.paymentStatus !== 'PAID' &&
      hasOrderUnpaidPrintOverride(ord.events as ReadonlyArray<{ action?: string }> | undefined);
    const jobs = await autoDispatchOrderPrintJobs(db, studioId, ord.orderId, {
      allowUnpaidOverride,
    });
    if (jobs.some((j) => j.status === 'pending')) {
      dispatchedOrders += 1;
      notifyStudioPendingJobs(studioId);
      emitStudioEvent({
        type: 'print_job.updated',
        studioId,
        orderId: ord.orderId,
        jobStatus: 'pending',
      });
    }
  }
  return dispatchedOrders;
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

  const counts = { pending: 0, processing: 0, completed: 0, failed: 0, stalled: 0 };
  for (const d of docs) if (d.status in counts) counts[d.status as keyof typeof counts] += 1;
  return {
    totalJobs: docs.length,
    pendingCount: counts.pending,
    processingCount: counts.processing,
    completedCount: counts.completed,
    failedCount: counts.failed,
    stalledCount: counts.stalled,
  };
}
