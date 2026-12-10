import { FastifyBaseLogger } from 'fastify';
import { Db } from 'mongodb';
import { ORDER_AUDIT_ACTIONS } from '@snapprint/contracts';
import { reconcileOrdersForDeletedAsset } from './repositories/order-retention.repository.js';
import {
  claimNextExpiredAssetForDeletion,
  countOverdueAndFailedAssets,
  markAssetDeletionSucceeded,
  recordAssetDeletionFailure,
} from './repositories/photo-asset-retention.repository.js';
import { reconcileExpiredPrintJobsForAsset } from './repositories/print-job-retention.repository.js';
import { emitStudioEvent } from './studio-events.js';
import { deleteStorageObject, StorageService } from './storage/storage-service.js';

const ASSET_DELETION_LEASE_MS = 2 * 60_000;

export interface CleanupBatchSummary {
  claimed: number;
  deleted: number;
  notFoundReconciled: number;
  transientFailures: number;
  permanentFailures: number;
  overdueCount: number;
  permanentFailureCount: number;
}

export async function runDocumentCleanupBatch(params: {
  db: Db;
  storage: StorageService;
  log?: Pick<FastifyBaseLogger, 'info' | 'warn' | 'error'>;
  holderId: string;
  batchSize?: number;
  now?: Date;
}): Promise<CleanupBatchSummary> {
  const { db, storage, log, holderId, batchSize = 25 } = params;
  const summary: CleanupBatchSummary = {
    claimed: 0,
    deleted: 0,
    notFoundReconciled: 0,
    transientFailures: 0,
    permanentFailures: 0,
    overdueCount: 0,
    permanentFailureCount: 0,
  };

  for (let i = 0; i < batchSize; i++) {
    const now = params.now ?? new Date();
    const leaseUntil = new Date(now.getTime() + ASSET_DELETION_LEASE_MS);
    const asset = await claimNextExpiredAssetForDeletion(db, holderId, leaseUntil, now);
    if (!asset) break;
    summary.claimed += 1;

    await reconcileExpiredPrintJobsForAsset(db, asset.studioId, asset.assetId, now);
    const storageRes = await deleteStorageObject(storage, asset.storageKey);

    if (storageRes.outcome === 'deleted' || storageRes.outcome === 'not_found') {
      await markAssetDeletionSucceeded(db, asset.studioId, asset.assetId, 'retention_expired', now);
      const updatedOrderIds = await reconcileOrdersForDeletedAsset(
        db,
        asset.studioId,
        asset.assetId,
        'retention_expired',
        now,
        ORDER_AUDIT_ACTIONS.DOCUMENT_EXPIRED_DELETED
      );
      for (const orderId of updatedOrderIds) {
        emitStudioEvent({ type: 'order.status_changed', studioId: asset.studioId, orderId });
      }
      if (storageRes.outcome === 'deleted') summary.deleted += 1;
      else summary.notFoundReconciled += 1;
    } else {
      const failure = await recordAssetDeletionFailure(
        db,
        asset.studioId,
        asset.assetId,
        storageRes.outcome,
        storageRes.errorMessage || 'Storage deletion failed',
        now
      );
      if (failure.isPermanent) {
        summary.permanentFailures += 1;
        log?.error(
          {
            studioId: asset.studioId,
            assetId: asset.assetId,
            attempts: failure.attempts,
            error: storageRes.errorMessage,
          },
          'Permanent document storage deletion failure requires operational attention'
        );
      } else {
        summary.transientFailures += 1;
      }
    }
  }

  const metrics = await countOverdueAndFailedAssets(db, params.now ?? new Date());
  summary.overdueCount = metrics.overdueCount;
  summary.permanentFailureCount = metrics.permanentFailureCount;
  return summary;
}
