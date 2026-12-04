import { Db } from 'mongodb';
import {
  atomicClaimNextPendingJobs,
  hasPendingPrintJobs,
  releaseClaimedPrintJobToPending,
  sweepStalledPrintJobs,
} from './repositories/print-job-claim.repository.js';
import { PrintJobDocument } from './repositories/print-job.repository.js';
import {
  getStudioSubscription,
  isJobEntitledForFulfillment,
} from './repositories/subscription.repository.js';

const STALLED_SWEEP_INTERVAL_MS = 60_000;
const lastStalledSweepByDb = new WeakMap<Db, Map<string, number>>();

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

export async function claimEligibleStudioJobs(
  db: Db,
  studioId: string,
  deviceId: string
): Promise<PrintJobDocument[]> {
  const pendingAvailable = await hasPendingPrintJobs(db, studioId);
  if (!pendingAvailable) return [];

  const sub = await getStudioSubscription(db, studioId);
  const claimedJobs = await atomicClaimNextPendingJobs(db, studioId, deviceId, 5, {
    skipStalledSweep: true,
  });

  const eligibleJobs: PrintJobDocument[] = [];
  for (const job of claimedJobs) {
    const entitled = await isJobEntitledForFulfillment(db, studioId, job.orderId, sub);
    if (entitled) eligibleJobs.push(job);
    else await releaseClaimedPrintJobToPending(db, studioId, job.jobId);
  }
  return eligibleJobs;
}
