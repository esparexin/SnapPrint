import { randomBytes } from 'node:crypto';
import { FastifyBaseLogger } from 'fastify';
import { Db } from 'mongodb';
import { CleanupBatchSummary, runDocumentCleanupBatch } from './document-cleanup-batch.js';
import {
  acquireWorkerLease,
  releaseExpiredAssetLocks,
  releaseWorkerLease,
} from './repositories/photo-asset-retention.repository.js';
import { StorageService } from './storage/storage-service.js';

const CLEANUP_LEASE_ID = 'document_cleanup_worker';
const WORKER_LEASE_TTL_MS = 55_000;
const DEFAULT_CLEANUP_INTERVAL_MS = 60_000;
const DEFAULT_CLEANUP_BATCH_SIZE = 25;

export interface DocumentCleanupWorker {
  start(): void;
  stop(): Promise<void>;
  runOnce(now?: Date): Promise<CleanupBatchSummary | null>;
}

export function createDocumentCleanupWorker(params: {
  getDb: () => Db;
  getStorage: () => StorageService;
  log?: Pick<FastifyBaseLogger, 'info' | 'warn' | 'error'>;
  intervalMs?: number;
  batchSize?: number;
  enabled?: boolean;
}): DocumentCleanupWorker {
  const intervalMs = params.intervalMs ?? DEFAULT_CLEANUP_INTERVAL_MS;
  const batchSize = params.batchSize ?? DEFAULT_CLEANUP_BATCH_SIZE;
  const enabled = params.enabled !== false;
  const holderId = `cleanup_${process.pid}_${randomBytes(4).toString('hex')}`;

  let timer: ReturnType<typeof setInterval> | null = null;
  let stopped = false;
  let inFlight: Promise<CleanupBatchSummary | null> | null = null;

  async function executeSweep(
    isStartupRecovery: boolean,
    now?: Date
  ): Promise<CleanupBatchSummary | null> {
    if (!enabled || stopped) return null;
    const db = params.getDb();
    const effectiveNow = now ?? new Date();
    const acquired = await acquireWorkerLease(
      db,
      CLEANUP_LEASE_ID,
      holderId,
      WORKER_LEASE_TTL_MS,
      effectiveNow
    );
    if (!acquired) return null;

    try {
      if (isStartupRecovery) {
        const recoveredLocks = await releaseExpiredAssetLocks(db, effectiveNow);
        if (recoveredLocks > 0) {
          params.log?.info(
            { recoveredLocks },
            'Recovered expired document deletion locks on startup'
          );
        }
      }

      const summary = await runDocumentCleanupBatch({
        db,
        storage: params.getStorage(),
        log: params.log,
        holderId,
        batchSize,
        now,
      });

      if (summary.claimed > 0 || summary.overdueCount > 0 || summary.permanentFailureCount > 0) {
        params.log?.info(
          { ...summary, isStartupRecovery },
          'Document retention cleanup sweep completed'
        );
      }
      return summary;
    } catch (err) {
      params.log?.error({ err, isStartupRecovery }, 'Document retention cleanup sweep failed');
      return null;
    } finally {
      await releaseWorkerLease(db, CLEANUP_LEASE_ID, holderId).catch(() => {});
    }
  }

  function runTracked(isStartupRecovery: boolean, now?: Date): Promise<CleanupBatchSummary | null> {
    if (inFlight) return inFlight;
    inFlight = executeSweep(isStartupRecovery, now).finally(() => {
      inFlight = null;
    });
    return inFlight;
  }

  return {
    start() {
      if (!enabled || timer) return;
      stopped = false;
      void runTracked(true);
      timer = setInterval(() => {
        void runTracked(false);
      }, intervalMs);
    },
    async stop() {
      stopped = true;
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      if (inFlight) {
        await inFlight.catch(() => {});
      }
    },
    runOnce(now?: Date) {
      return runTracked(false, now);
    },
  };
}
