import { Db } from 'mongodb';
import { OrderDocument, ORDERS_COLLECTION } from '../repositories/order.repository.js';
import { PRINT_JOBS_COLLECTION, PrintJobDocument } from '../repositories/print-job.repository.js';

export const TARGET_INDEX_NAME = 'uid_print_job_studio_order_item';

const STATUS_PRIORITY: Record<string, number> = {
  completed: 5,
  processing: 4,
  pending: 3,
  stalled: 2,
  failed: 1,
};

function toTime(val: unknown, fallback: number): number {
  if (val instanceof Date) return val.getTime();
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return fallback;
}

export function selectCanonicalPrintJob(jobs: readonly PrintJobDocument[]): PrintJobDocument {
  if (jobs.length === 0) {
    throw new Error('Cannot select canonical print job from empty array.');
  }
  const sorted = [...jobs].sort((a, b) => {
    const rankDiff = (STATUS_PRIORITY[b.status] ?? 0) - (STATUS_PRIORITY[a.status] ?? 0);
    if (rankDiff !== 0) return rankDiff;

    if (a.status === 'completed' && b.status === 'completed') {
      const compDiff =
        toTime(a.completedAt, toTime(a.createdAt, Infinity)) -
        toTime(b.completedAt, toTime(b.createdAt, Infinity));
      if (compDiff !== 0) return compDiff;
    } else if (a.status === 'failed' && b.status === 'failed') {
      const updDiff = toTime(b.updatedAt, 0) - toTime(a.updatedAt, 0);
      if (updDiff !== 0) return updDiff;
    }

    const createdDiff = toTime(a.createdAt, Infinity) - toTime(b.createdAt, Infinity);
    if (createdDiff !== 0) return createdDiff;

    return a.jobId.localeCompare(b.jobId);
  });
  return sorted[0]!;
}

export interface DuplicateGroupSummary {
  studioId: string;
  orderId: string;
  itemId: string;
  totalCount: number;
  canonicalJobId: string;
  canonicalStatus: string;
  supersededJobIds: string[];
  supersededStatuses: string[];
}

export async function inspectPrintJobState(db: Db) {
  const col = db.collection<PrintJobDocument>(PRINT_JOBS_COLLECTION);
  const now = new Date();
  const totalPrintJobs = await col.countDocuments({});
  const nullOrMissingKeys = await db.collection(PRINT_JOBS_COLLECTION).countDocuments({
    $or: [
      { studioId: { $in: [null, ''] } },
      { studioId: { $exists: false } },
      { orderId: { $in: [null, ''] } },
      { orderId: { $exists: false } },
      { itemId: { $in: [null, ''] } },
      { itemId: { $exists: false } },
    ],
  });

  const dupAgg = await col
    .aggregate<{ _id: { studioId: string; orderId: string; itemId: string }; count: number }>([
      {
        $group: {
          _id: { studioId: '$studioId', orderId: '$orderId', itemId: '$itemId' },
          count: { $sum: 1 },
        },
      },
      { $match: { count: { $gt: 1 } } },
      { $sort: { count: -1 } },
    ])
    .toArray();

  const blockers: string[] = [];
  if (nullOrMissingKeys > 0) {
    blockers.push(`Found ${nullOrMissingKeys} print_jobs missing studioId, orderId, or itemId.`);
  }

  const duplicateGroups: DuplicateGroupSummary[] = [];
  const rawSupersededByGroup: Array<{
    key: { studioId: string; orderId: string; itemId: string };
    canonicalJobId: string;
    supersededDocs: PrintJobDocument[];
  }> = [];

  for (const grp of dupAgg) {
    const { studioId, orderId, itemId } = grp._id;
    const docs = await col
      .find({ studioId, orderId, itemId }, { projection: { _id: 0 } })
      .sort({ createdAt: 1, jobId: 1 })
      .toArray();
    const activeLease = docs.some(
      (d) =>
        d.status === 'processing' &&
        d.leaseExpiresAt &&
        new Date(d.leaseExpiresAt).getTime() > now.getTime()
    );
    if (activeLease) {
      blockers.push(
        `Active unexpired processing lease detected in duplicate group (${studioId}/${orderId}/${itemId}).`
      );
    }
    const canonical = selectCanonicalPrintJob(docs);
    const superseded = docs.filter((d) => d.jobId !== canonical.jobId);
    duplicateGroups.push({
      studioId,
      orderId,
      itemId,
      totalCount: docs.length,
      canonicalJobId: canonical.jobId,
      canonicalStatus: canonical.status,
      supersededJobIds: superseded.map((d) => d.jobId),
      supersededStatuses: superseded.map((d) => d.status),
    });
    rawSupersededByGroup.push({
      key: { studioId, orderId, itemId },
      canonicalJobId: canonical.jobId,
      supersededDocs: superseded,
    });
  }

  const paidOrdersMissingMarker = await db
    .collection<OrderDocument>(ORDERS_COLLECTION)
    .find(
      { paymentStatus: 'PAID', jobsDispatchedAt: { $exists: false } },
      { projection: { _id: 0, studioId: 1, orderId: 1, items: 1 } }
    )
    .toArray();

  const completeOrdersToBackfill: Array<{ studioId: string; orderId: string }> = [];
  for (const ord of paidOrdersMissingMarker) {
    const expectedCount = Array.isArray(ord.items) ? ord.items.length : 0;
    if (expectedCount === 0) continue;
    const orderJobs = await col
      .find({ studioId: ord.studioId, orderId: ord.orderId }, { projection: { _id: 0, itemId: 1 } })
      .toArray();
    const presentItems = new Set(orderJobs.map((j) => j.itemId));
    let allPresent = true;
    for (let i = 0; i < expectedCount; i++) {
      if (!presentItems.has(`item_${i + 1}`)) {
        allPresent = false;
        break;
      }
    }
    if (allPresent) {
      completeOrdersToBackfill.push({ studioId: ord.studioId, orderId: ord.orderId });
    }
  }

  const indexes = await col.listIndexes().toArray();
  const hasUniqueIndex = indexes.some(
    (idx) => idx.name === TARGET_INDEX_NAME && Boolean(idx.unique)
  );

  return {
    totalPrintJobs,
    nullOrMissingKeys,
    duplicateGroups,
    rawSupersededByGroup,
    completeOrdersToBackfill,
    hasUniqueIndex,
    blockers,
  };
}
