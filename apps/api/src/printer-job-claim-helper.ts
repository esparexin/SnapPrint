import { Db } from 'mongodb';
import { isSubscriptionActive } from '@snapprint/domain';
import { findOrderById } from './repositories/order.repository.js';
import { findPhotoAssetsByStudioAndAssetIds } from './repositories/photo-asset.repository.js';
import {
  checkJobAssetAccessible,
  failClaimedExpiredPrintJob,
  reconcileExpiredPrintJobsForAsset,
} from './repositories/print-job-retention.repository.js';
import { recordOrderDocumentExpiredAudit } from './repositories/order-retention.repository.js';
import { isDocumentAccessible } from '@snapprint/domain';
import {
  atomicClaimNextPendingJobs,
  hasPendingPrintJobs,
  releaseClaimedPrintJobToPending,
  requeuePrintJob,
  sweepStalledPrintJobs,
} from './repositories/print-job-claim.repository.js';
import {
  findPendingPrintJobsByStudio,
  findPrintJobById,
  PrintJobDocument,
} from './repositories/print-job.repository.js';
import {
  getStudioSubscription,
  isJobEntitledForFulfillment,
} from './repositories/subscription.repository.js';

const STALLED_SWEEP_INTERVAL_MS = 60_000;
const ENTITLEMENT_SCAN_BATCH_SIZE = 50;
const lastStalledSweepByDb = new WeakMap<Db, Map<string, number>>();

type LoadedSubscription = NonNullable<Awaited<ReturnType<typeof getStudioSubscription>>>;

async function findEntitledPendingOrderIds(
  db: Db,
  studioId: string,
  deviceId: string,
  sub: LoadedSubscription,
  maxEligible: number = 5
): Promise<string[]> {
  const seenOrders = new Set<string>();
  const entitled: string[] = [];
  for (let skip = 0; entitled.length < maxEligible; skip += ENTITLEMENT_SCAN_BATCH_SIZE) {
    const batch = await findPendingPrintJobsByStudio(
      db,
      studioId,
      ENTITLEMENT_SCAN_BATCH_SIZE,
      skip
    );
    if (batch.length === 0) break;
    for (const job of batch) {
      if (job.deviceId && job.deviceId !== deviceId) continue;
      if (seenOrders.has(job.orderId)) continue;
      seenOrders.add(job.orderId);
      if (await isJobEntitledForFulfillment(db, studioId, job.orderId, sub)) {
        entitled.push(job.orderId);
        if (entitled.length >= maxEligible) break;
      }
    }
    if (batch.length < ENTITLEMENT_SCAN_BATCH_SIZE) break;
  }
  return entitled;
}

export async function maybeSweepStalledJobs(db: Db, studioId: string): Promise<void> {
  let studioSweeps = lastStalledSweepByDb.get(db);
  if (!studioSweeps) {
    studioSweeps = new Map();
    lastStalledSweepByDb.set(db, studioSweeps);
  }
  const now = Date.now();
  const lastSweepAt = studioSweeps.get(studioId) ?? 0;
  if (now - lastSweepAt < STALLED_SWEEP_INTERVAL_MS) return;
  studioSweeps.set(studioId, now);
  await sweepStalledPrintJobs(db, studioId);
}

export async function claimDevicePendingJobs(
  db: Db,
  device: { studioId: string; deviceId: string; agentVersion?: string }
): Promise<PrintJobDocument[]> {
  return claimEligibleStudioJobs(db, device.studioId, device.deviceId, device.agentVersion);
}

export async function claimEligibleStudioJobs(
  db: Db,
  studioId: string,
  deviceId: string,
  deviceAgentVersion?: string
): Promise<PrintJobDocument[]> {
  const pendingAvailable = await hasPendingPrintJobs(db, studioId);
  if (!pendingAvailable) return [];

  const sub = await getStudioSubscription(db, studioId);
  if (!sub) return [];

  let eligibleOrderIds: string[] | undefined;
  if (!isSubscriptionActive(sub.expiresAt)) {
    eligibleOrderIds = await findEntitledPendingOrderIds(db, studioId, deviceId, sub, 5);
    if (eligibleOrderIds.length === 0) return [];
  }

  const claimedJobs = await atomicClaimNextPendingJobs(db, studioId, deviceId, 5, {
    skipStalledSweep: true,
    eligibleOrderIds,
    deviceAgentVersion,
  });

  const eligibleJobs: PrintJobDocument[] = [];
  let releasedUnentitled = false;
  for (const job of claimedJobs) {
    const entitled = await isJobEntitledForFulfillment(db, studioId, job.orderId, sub);
    if (entitled) eligibleJobs.push(job);
    else {
      releasedUnentitled = true;
      await releaseClaimedPrintJobToPending(db, studioId, job.jobId);
    }
  }

  // If a queued unpaid/unentitled job was released while subscription is active, retry with filtered order IDs
  // so an unentitled head-of-line job cannot starve paid jobs behind it.
  if (releasedUnentitled && eligibleOrderIds === undefined && eligibleJobs.length === 0) {
    const filteredOrderIds = await findEntitledPendingOrderIds(db, studioId, deviceId, sub, 5);
    if (filteredOrderIds.length === 0) return [];
    const retryClaimed = await atomicClaimNextPendingJobs(db, studioId, deviceId, 5, {
      skipStalledSweep: true,
      eligibleOrderIds: filteredOrderIds,
      deviceAgentVersion,
    });
    for (const job of retryClaimed) {
      if (await isJobEntitledForFulfillment(db, studioId, job.orderId, sub)) {
        eligibleJobs.push(job);
      } else {
        await releaseClaimedPrintJobToPending(db, studioId, job.jobId);
      }
    }
  }
  const assetMap = await findPhotoAssetsByStudioAndAssetIds(
    db,
    studioId,
    eligibleJobs.map((j) => j.assetId)
  );
  const now = new Date();
  const validJobs: PrintJobDocument[] = [];
  for (const job of eligibleJobs) {
    const asset = assetMap.get(job.assetId);
    if (asset && !isDocumentAccessible(asset, now)) {
      await failClaimedExpiredPrintJob(db, studioId, job.jobId, now);
      await reconcileExpiredPrintJobsForAsset(db, studioId, job.assetId, now);
      await recordOrderDocumentExpiredAudit(db, studioId, job.orderId, job.assetId, now);
      continue;
    }
    validJobs.push(job);
  }
  return validJobs;
}

export async function verifyAgentJobFulfillmentAccess(
  db: Db,
  studioId: string,
  orderId: string
): Promise<{ allowed: true } | { allowed: false; code: string; message: string }> {
  const order = await findOrderById(db, studioId, orderId);
  if (!order || order.paymentStatus !== 'PAID') {
    return {
      allowed: false,
      code: 'PAYMENT_REQUIRED_BEFORE_PRINT',
      message: 'Confirmed payment is required before downloading print job documents.',
    };
  }
  const sub = await getStudioSubscription(db, studioId);
  const entitled = await isJobEntitledForFulfillment(db, studioId, orderId, sub);
  if (!entitled) {
    return {
      allowed: false,
      code: 'SUBSCRIPTION_EXPIRED',
      message: 'Print job is not entitled for physical spooling under current subscription.',
    };
  }
  return { allowed: true };
}

export async function requeuePaidPrintJob(
  db: Db,
  studioId: string,
  jobId: string
): Promise<
  | { ok: true; job: PrintJobDocument }
  | { ok: false; statusCode: 403 | 404 | 410; code: string; message: string }
> {
  const existingJob = await findPrintJobById(db, studioId, jobId);
  if (existingJob) {
    const order = await findOrderById(db, studioId, existingJob.orderId);
    if (!order || order.paymentStatus !== 'PAID') {
      return {
        ok: false,
        statusCode: 403,
        code: 'PAYMENT_REQUIRED_BEFORE_PRINT',
        message: 'Confirmed payment is required before requeuing a print job.',
      };
    }
    const assetCheck = await checkJobAssetAccessible(
      db,
      studioId,
      existingJob.orderId,
      existingJob.assetId
    );
    if (!assetCheck.ok) {
      return {
        ok: false,
        statusCode: assetCheck.statusCode as 410,
        code: assetCheck.code,
        message: assetCheck.message,
      };
    }
  }
  const requeued = await requeuePrintJob(db, studioId, jobId);
  if (!requeued) {
    return {
      ok: false,
      statusCode: 404,
      code: 'JOB_NOT_REQUEUEABLE',
      message: 'Job not found or not in stalled/failed state.',
    };
  }
  return { ok: true, job: requeued };
}
