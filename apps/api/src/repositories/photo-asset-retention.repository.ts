import { Db } from 'mongodb';
import { DocumentDeletionReason, PhotoAsset } from '@snapprint/contracts';
import {
  PHOTO_ASSETS_COLLECTION,
  PhotoAssetDocument,
  toPhotoAssetContract,
} from './photo-asset.repository.js';

export const WORKER_LEASES_COLLECTION = 'worker_leases';
export const MAX_DELETION_RETRY_ATTEMPTS = 10;

interface WorkerLeaseDocument {
  leaseId: string;
  holderId: string;
  expiresAt: Date;
  acquiredAt: Date;
}

export async function acquireWorkerLease(
  db: Db,
  leaseId: string,
  holderId: string,
  ttlMs: number,
  now: Date = new Date()
): Promise<boolean> {
  const expiresAt = new Date(now.getTime() + ttlMs);
  try {
    const doc = await db.collection<WorkerLeaseDocument>(WORKER_LEASES_COLLECTION).findOneAndUpdate(
      {
        leaseId,
        $or: [{ holderId }, { expiresAt: { $lte: now } }],
      },
      {
        $set: { leaseId, holderId, expiresAt, acquiredAt: now },
      },
      { upsert: true, returnDocument: 'after', projection: { _id: 0 } }
    );
    return doc?.holderId === holderId;
  } catch (err) {
    if (typeof err === 'object' && err !== null && (err as { code?: number }).code === 11000) {
      return false;
    }
    throw err;
  }
}

export async function renewWorkerLease(
  db: Db,
  leaseId: string,
  holderId: string,
  ttlMs: number,
  now: Date = new Date()
): Promise<boolean> {
  const result = await db
    .collection<WorkerLeaseDocument>(WORKER_LEASES_COLLECTION)
    .updateOne(
      { leaseId, holderId, expiresAt: { $gt: now } },
      { $set: { expiresAt: new Date(now.getTime() + ttlMs) } }
    );
  return result.matchedCount === 1;
}

export async function releaseWorkerLease(db: Db, leaseId: string, holderId: string): Promise<void> {
  await db
    .collection<WorkerLeaseDocument>(WORKER_LEASES_COLLECTION)
    .deleteOne({ leaseId, holderId });
}

export async function acquireAssetDeletionLock(
  db: Db,
  studioId: string,
  assetId: string,
  holderId: string,
  leaseUntil: Date,
  now: Date = new Date()
): Promise<PhotoAsset | null> {
  const doc = await db.collection<PhotoAssetDocument>(PHOTO_ASSETS_COLLECTION).findOneAndUpdate(
    {
      studioId,
      assetId,
      deletionStatus: { $ne: 'deleted' },
      $or: [{ deletionLockUntil: { $exists: false } }, { deletionLockUntil: { $lt: now } }],
    },
    {
      $set: {
        deletionStatus: 'deletion_pending',
        deletionLockUntil: leaseUntil,
        deletionLockedBy: holderId,
        updatedAt: now,
      },
    },
    { returnDocument: 'after', projection: { _id: 0 } }
  );
  return doc ? toPhotoAssetContract(doc) : null;
}

export async function claimNextExpiredAssetForDeletion(
  db: Db,
  holderId: string,
  leaseUntil: Date,
  now: Date = new Date()
): Promise<PhotoAsset | null> {
  const doc = await db.collection<PhotoAssetDocument>(PHOTO_ASSETS_COLLECTION).findOneAndUpdate(
    {
      deletionStatus: { $in: ['active', 'deletion_pending'] },
      expiresAt: { $lte: now },
      permanentFailureAt: { $exists: false },
      $and: [
        { $or: [{ deletionLockUntil: { $exists: false } }, { deletionLockUntil: { $lt: now } }] },
        {
          $or: [
            { nextDeletionAttemptAt: { $exists: false } },
            { nextDeletionAttemptAt: { $lte: now } },
          ],
        },
        {
          $or: [
            { pendingOrderRefs: { $exists: false } },
            { pendingOrderRefs: { $lte: 0 } },
            { pendingOrderPinExpiresAt: { $lte: now } },
          ],
        },
      ],
    },
    {
      $set: {
        deletionStatus: 'deletion_pending',
        deletionLockUntil: leaseUntil,
        deletionLockedBy: holderId,
        updatedAt: now,
      },
    },
    { sort: { expiresAt: 1 }, returnDocument: 'after', projection: { _id: 0 } }
  );
  return doc ? toPhotoAssetContract(doc) : null;
}

export async function markAssetDeletionSucceeded(
  db: Db,
  studioId: string,
  assetId: string,
  reason: DocumentDeletionReason,
  deletedAt: Date = new Date()
): Promise<void> {
  await db.collection<PhotoAssetDocument>(PHOTO_ASSETS_COLLECTION).updateOne(
    { studioId, assetId },
    {
      $set: {
        deletionStatus: 'deleted',
        deletedAt,
        deletionReason: reason,
        updatedAt: deletedAt,
      },
      $unset: {
        deletionLockUntil: '',
        deletionLockedBy: '',
        lastDeletionError: '',
        nextDeletionAttemptAt: '',
        permanentFailureAt: '',
      },
    }
  );
}

export function computeRetryBackoffMs(attempt: number): number {
  const clamped = Math.max(1, Math.min(attempt, 8));
  return Math.min(60 * 60_000, 60_000 * Math.pow(2, clamped - 1));
}

export async function recordAssetDeletionFailure(
  db: Db,
  studioId: string,
  assetId: string,
  outcome: 'transient_failure' | 'permanent_failure',
  errorMessage: string,
  now: Date = new Date(),
  maxAttempts: number = MAX_DELETION_RETRY_ATTEMPTS
): Promise<{ attempts: number; isPermanent: boolean }> {
  const existing = await db
    .collection<PhotoAssetDocument>(PHOTO_ASSETS_COLLECTION)
    .findOne({ studioId, assetId }, { projection: { _id: 0, deletionAttempts: 1 } });
  const nextAttempts = (existing?.deletionAttempts ?? 0) + 1;
  const isPermanent = outcome === 'permanent_failure' || nextAttempts >= maxAttempts;

  const setFields: Record<string, unknown> = {
    deletionStatus: 'deletion_pending',
    deletionAttempts: nextAttempts,
    lastDeletionError: errorMessage.slice(0, 480),
    updatedAt: now,
  };
  if (isPermanent) {
    setFields.permanentFailureAt = now;
  } else {
    setFields.nextDeletionAttemptAt = new Date(now.getTime() + computeRetryBackoffMs(nextAttempts));
  }

  await db.collection<PhotoAssetDocument>(PHOTO_ASSETS_COLLECTION).updateOne(
    { studioId, assetId },
    {
      $set: setFields,
      $unset: { deletionLockUntil: '', deletionLockedBy: '' },
    }
  );
  return { attempts: nextAttempts, isPermanent };
}

export async function releaseExpiredAssetLocks(db: Db, now: Date = new Date()): Promise<number> {
  const res = await db
    .collection<PhotoAssetDocument>(PHOTO_ASSETS_COLLECTION)
    .updateMany(
      { deletionStatus: 'deletion_pending', deletionLockUntil: { $lt: now } },
      { $unset: { deletionLockUntil: '', deletionLockedBy: '' }, $set: { updatedAt: now } }
    );
  return res.modifiedCount;
}

export async function countOverdueAndFailedAssets(
  db: Db,
  now: Date = new Date()
): Promise<{ overdueCount: number; permanentFailureCount: number }> {
  const col = db.collection<PhotoAssetDocument>(PHOTO_ASSETS_COLLECTION);
  const [overdueCount, permanentFailureCount] = await Promise.all([
    col.countDocuments({
      deletionStatus: { $in: ['active', 'deletion_pending'] },
      expiresAt: { $lte: now },
    }),
    col.countDocuments({
      deletionStatus: 'deletion_pending',
      permanentFailureAt: { $exists: true },
    }),
  ]);
  return { overdueCount, permanentFailureCount };
}
