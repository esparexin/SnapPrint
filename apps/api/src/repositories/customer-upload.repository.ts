import type { PhotoAsset } from '@snapprint/contracts';
import { validateUploadRequest } from '@snapprint/domain';
import type { Db } from 'mongodb';
import { withoutStoragePrefix } from '../storage/s3-storage-key.js';
import {
  countPhotoAssetsBySession,
  createPhotoAssetRecord,
  PHOTO_ASSETS_COLLECTION,
  type PhotoAssetDocument,
  toPhotoAssetContract,
} from './photo-asset.repository.js';

const UPLOAD_RESERVATION_MS = 5 * 60_000;

export type UploadReservation =
  | { kind: 'stored'; asset: PhotoAsset }
  | { kind: 'reserved'; storageKey: string }
  | { kind: 'error'; status: number; code: string; message: string };

// Called while the tenant/session upload admission lease is held.
export async function reserveCustomerUpload(
  db: Db,
  asset: PhotoAsset,
  hash: string,
  owner: string,
  now = new Date()
): Promise<UploadReservation> {
  const scope = { studioId: asset.studioId, sessionId: asset.sessionId, assetId: asset.assetId };
  const col = db.collection<PhotoAssetDocument>(PHOTO_ASSETS_COLLECTION);
  const existing = await col.findOne(scope, { projection: { _id: 0 } });
  const expires = new Date(now.getTime() + UPLOAD_RESERVATION_MS);
  if (existing) {
    if (
      existing.uploadHash !== hash ||
      withoutStoragePrefix(existing.storageKey) !== withoutStoragePrefix(asset.storageKey) ||
      existing.deletionStatus !== 'active' ||
      (existing.expiresAt && existing.expiresAt <= now)
    ) {
      return {
        kind: 'error',
        status: 409,
        code: 'UPLOAD_CONFLICT',
        message: 'This upload identifier has already been used.',
      };
    }
    if (!existing.pendingUpload) return { kind: 'stored', asset: toPhotoAssetContract(existing) };
    const updated = await col.updateOne(
      {
        ...scope,
        pendingUploadUntil: { $lte: now },
        pendingUpload: true,
        deletionStatus: 'active',
      },
      { $set: { uploadOwner: owner, pendingUploadUntil: expires } }
    );
    return updated.matchedCount === 1
      ? { kind: 'reserved', storageKey: existing.storageKey }
      : {
          kind: 'error',
          status: 409,
          code: 'UPLOAD_IN_PROGRESS',
          message: 'This file is still being uploaded. Please try again shortly.',
        };
  }

  const currentSessionFilesCount = await countPhotoAssetsBySession(
    db,
    asset.studioId,
    asset.sessionId
  );
  const policy = validateUploadRequest({ ...asset, currentSessionFilesCount });
  if (!policy.ok)
    return {
      kind: 'error',
      status: 400,
      code: 'UPLOAD_POLICY_VIOLATION',
      message: policy.error ?? 'This upload is not allowed.',
    };
  try {
    await createPhotoAssetRecord(db, asset, {
      pendingUpload: true,
      uploadHash: hash,
      pendingUploadUntil: expires,
      uploadOwner: owner,
    });
  } catch (error) {
    if ((error as { code?: number } | null)?.code !== 11000) throw error;
    return {
      kind: 'error',
      status: 409,
      code: 'UPLOAD_CONFLICT',
      message: 'This upload identifier has already been used.',
    };
  }
  return { kind: 'reserved', storageKey: asset.storageKey };
}

export async function completeCustomerUpload(db: Db, asset: PhotoAsset, owner: string) {
  const doc = await db.collection<PhotoAssetDocument>(PHOTO_ASSETS_COLLECTION).findOneAndUpdate(
    {
      studioId: asset.studioId,
      sessionId: asset.sessionId,
      assetId: asset.assetId,
      uploadOwner: owner,
      pendingUpload: true,
      deletionStatus: 'active',
    },
    { $unset: { pendingUpload: '', pendingUploadUntil: '', uploadOwner: '' } },
    { returnDocument: 'after', projection: { _id: 0 } }
  );
  return doc ? toPhotoAssetContract(doc) : null;
}

export async function claimFailedUploadCleanup(db: Db, asset: PhotoAsset, owner: string) {
  const now = new Date();
  const result = await db.collection<PhotoAssetDocument>(PHOTO_ASSETS_COLLECTION).updateOne(
    {
      studioId: asset.studioId,
      sessionId: asset.sessionId,
      assetId: asset.assetId,
      uploadOwner: owner,
      pendingUploadUntil: { $gt: now },
      pendingUpload: true,
      deletionStatus: 'active',
    },
    { $set: { deletionStatus: 'deletion_pending' } }
  );
  return result.matchedCount === 1;
}
