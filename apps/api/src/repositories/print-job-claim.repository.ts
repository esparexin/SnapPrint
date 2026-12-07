import { Db } from 'mongodb';
import { isAgentVersionAtLeast } from '@snapprint/domain';
import { PRINTERS_COLLECTION, StudioPrinterDocument } from './printer.repository.js';
import { PRINT_JOBS_COLLECTION, PrintJobDocument } from './print-job.repository.js';

export const JOB_LEASE_DURATION_MS = 600_000; // 10 minutes lease
const SYNC_SAFETY_FLUSH_INTERVAL_MS = 5 * 60_000;
const lastSyncFlushByDb = new WeakMap<Db, Map<string, number>>();

export function shouldRunSyncFlush(db: Db, studioId: string, immediate: boolean): boolean {
  let studioMap = lastSyncFlushByDb.get(db);
  if (!studioMap) {
    studioMap = new Map();
    lastSyncFlushByDb.set(db, studioMap);
  }
  const now = Date.now();
  const last = studioMap.get(studioId) ?? 0;
  if (!immediate && now - last < SYNC_SAFETY_FLUSH_INTERVAL_MS) return false;
  studioMap.set(studioId, now);
  return true;
}

export async function hasPendingPrintJobs(db: Db, studioId: string): Promise<boolean> {
  const doc = await db
    .collection<PrintJobDocument>(PRINT_JOBS_COLLECTION)
    .findOne({ studioId, status: 'pending' }, { projection: { _id: 1 } });
  return Boolean(doc);
}

export async function sweepStalledPrintJobs(db: Db, studioId: string): Promise<void> {
  const now = new Date();
  const staleCutoff = new Date(now.getTime() - JOB_LEASE_DURATION_MS);
  await db.collection<PrintJobDocument>(PRINT_JOBS_COLLECTION).updateMany(
    {
      studioId,
      status: 'processing',
      $or: [{ leaseExpiresAt: { $lt: now } }, { updatedAt: { $lt: staleCutoff } }],
    },
    {
      $set: {
        status: 'stalled',
        updatedAt: now,
        errorMessage: 'Job processing lease expired without completion (stalled).',
      },
    }
  );
}

export async function atomicClaimNextPendingJobs(
  db: Db,
  studioId: string,
  deviceId: string,
  limit: number = 5,
  options?: {
    skipStalledSweep?: boolean;
    eligibleOrderIds?: readonly string[];
    deviceAgentVersion?: string;
  }
): Promise<PrintJobDocument[]> {
  if (options?.eligibleOrderIds && options.eligibleOrderIds.length === 0) {
    return [];
  }
  const now = new Date();
  const leaseExpiry = new Date(now.getTime() + JOB_LEASE_DURATION_MS);

  if (!options?.skipStalledSweep) {
    await sweepStalledPrintJobs(db, studioId);
  }

  // Find printers that belong to other workstations in this studio to prevent rogue claiming
  const otherPrinters = await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .find(
      { studioId, deviceId: { $exists: true, $ne: deviceId } },
      { projection: { _id: 0, id: 1 } }
    )
    .toArray();
  const otherPrinterIds = otherPrinters.map((p) => p.id);

  const allowStrictScalingJobs =
    !options?.deviceAgentVersion || isAgentVersionAtLeast(options.deviceAgentVersion);

  const claimed: PrintJobDocument[] = [];
  for (let i = 0; i < limit; i++) {
    const filter: Record<string, unknown> = {
      studioId,
      status: 'pending',
      $or: [{ deviceId }, { deviceId: { $exists: false } }, { deviceId: '' }],
    };
    if (!allowStrictScalingJobs) {
      filter.scaling = { $nin: ['actual_size', 'shrink_to_fit'] };
      filter.orientation = { $ne: 'landscape' };
      filter.isPrecomposedOutput = { $ne: true };
    }
    if (options?.eligibleOrderIds) {
      filter.orderId = { $in: [...options.eligibleOrderIds] };
    }
    if (otherPrinterIds.length > 0) {
      filter.targetPrinterId = { $nin: otherPrinterIds };
    }

    const res = await db.collection<PrintJobDocument>(PRINT_JOBS_COLLECTION).findOneAndUpdate(
      filter,
      {
        $set: {
          status: 'processing',
          claimedByDeviceId: deviceId,
          claimedAt: now,
          leaseExpiresAt: leaseExpiry,
          updatedAt: now,
        },
      },
      { sort: { createdAt: 1 }, returnDocument: 'after', projection: { _id: 0 } }
    );
    if (!res) break;
    claimed.push(res);
  }
  return claimed;
}

export async function syncRequeuedJobsDeviceBinding(
  db: Db,
  studioId: string,
  jobs: PrintJobDocument[]
): Promise<PrintJobDocument[]> {
  if (jobs.length === 0) return jobs;
  const printerIds = Array.from(new Set(jobs.map((j) => j.targetPrinterId).filter(Boolean)));
  if (printerIds.length === 0) return jobs;

  const printers = await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .find(
      { studioId, id: { $in: printerIds } },
      { projection: { _id: 0, id: 1, name: 1, deviceId: 1 } }
    )
    .toArray();
  const byId = new Map(printers.map((p) => [p.id, p]));
  const now = new Date();

  const updated: PrintJobDocument[] = [];
  for (const job of jobs) {
    const printer = byId.get(job.targetPrinterId);
    if (!printer) {
      updated.push(job);
      continue;
    }
    const nextDeviceId = printer.deviceId || undefined;
    const nextName = printer.name || job.printerName;
    if (nextDeviceId === job.deviceId && nextName === job.printerName) {
      updated.push(job);
      continue;
    }
    const updateOp: Record<string, unknown> = {
      $set: {
        printerName: nextName,
        updatedAt: now,
        ...(nextDeviceId ? { deviceId: nextDeviceId } : {}),
      },
    };
    if (!nextDeviceId) {
      updateOp.$unset = { deviceId: '' };
    }
    await db
      .collection<PrintJobDocument>(PRINT_JOBS_COLLECTION)
      .updateOne({ studioId, jobId: job.jobId }, updateOp);
    updated.push({ ...job, deviceId: nextDeviceId, printerName: nextName, updatedAt: now });
  }
  return updated;
}

export async function requeuePrintJob(
  db: Db,
  studioId: string,
  jobId: string,
  reason?: string
): Promise<PrintJobDocument | null> {
  const now = new Date();
  const doc = await db.collection<PrintJobDocument>(PRINT_JOBS_COLLECTION).findOneAndUpdate(
    { studioId, jobId, status: { $in: ['stalled', 'failed'] } },
    {
      $set: {
        status: 'pending',
        updatedAt: now,
        errorMessage: reason ? `Operator requeued: ${reason}` : undefined,
      },
      $unset: { claimedByDeviceId: '', claimedAt: '', leaseExpiresAt: '' },
    },
    { returnDocument: 'after', projection: { _id: 0 } }
  );
  if (!doc) return null;
  const synced = await syncRequeuedJobsDeviceBinding(db, studioId, [doc]);
  return synced[0] ?? doc;
}

/** Releases a claimed job back to pending when subscription entitlement checks fail. */
export async function releaseClaimedPrintJobToPending(
  db: Db,
  studioId: string,
  jobId: string
): Promise<void> {
  await db.collection<PrintJobDocument>(PRINT_JOBS_COLLECTION).updateOne(
    { studioId, jobId, status: 'processing' },
    {
      $set: { status: 'pending', updatedAt: new Date() },
      $unset: { claimedByDeviceId: '', claimedAt: '', leaseExpiresAt: '' },
    }
  );
}
