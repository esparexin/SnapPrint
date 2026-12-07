import { Db } from 'mongodb';
import { isSubscriptionActive } from '@snapprint/domain';
import {
  atomicClaimNextPendingJobs,
  hasPendingPrintJobs,
  releaseClaimedPrintJobToPending,
  sweepStalledPrintJobs,
} from './repositories/print-job-claim.repository.js';
import {
  findPendingPrintJobsByStudio,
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
  for (const job of claimedJobs) {
    const entitled = await isJobEntitledForFulfillment(db, studioId, job.orderId, sub);
    if (entitled) eligibleJobs.push(job);
    else await releaseClaimedPrintJobToPending(db, studioId, job.jobId);
  }
  return eligibleJobs;
}
