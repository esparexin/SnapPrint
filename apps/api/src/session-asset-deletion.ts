import { Db } from 'mongodb';
import { PhotoAsset } from '@snapprint/contracts';
import {
  claimSessionAssetForDeletion,
  restoreClaimedSessionAsset,
} from './repositories/order-asset-admission.repository.js';
import { hasOrderReferencingAsset } from './repositories/order-retention.repository.js';
import { deleteStorageObject, StorageService } from './storage/storage-service.js';

export async function deleteCustomerSessionAsset(params: {
  db: Db;
  storage: StorageService;
  studioId: string;
  sessionId: string;
  asset: PhotoAsset;
}): Promise<{ ok: true } | { ok: false; statusCode: number; code: string; message: string }> {
  const { db, storage, studioId, sessionId, asset } = params;
  const inOrderErr = {
    ok: false as const,
    statusCode: 409,
    code: 'ASSET_IN_ORDER',
    message: 'Documents already attached to a submitted order cannot be removed from the session.',
  };
  if (await hasOrderReferencingAsset(db, studioId, asset.assetId)) return inOrderErr;
  const claim = await claimSessionAssetForDeletion(db, studioId, sessionId, asset.assetId);
  if (claim.status !== 'claimed') {
    if (claim.status === 'busy' || (await hasOrderReferencingAsset(db, studioId, asset.assetId))) {
      return inOrderErr;
    }
    return {
      ok: false,
      statusCode: 404,
      code: 'ASSET_NOT_FOUND',
      message: 'Document asset was not found in this session.',
    };
  }
  if (await hasOrderReferencingAsset(db, studioId, asset.assetId)) {
    await restoreClaimedSessionAsset(db, claim.doc);
    return inOrderErr;
  }
  const storageRes = await deleteStorageObject(storage, asset.storageKey);
  if (storageRes.outcome === 'transient_failure' || storageRes.outcome === 'permanent_failure') {
    await restoreClaimedSessionAsset(db, claim.doc);
    return {
      ok: false,
      statusCode: 502,
      code: 'STORAGE_DELETION_FAILED',
      message: storageRes.errorMessage || 'Failed to delete document binary from storage.',
    };
  }
  return { ok: true };
}
