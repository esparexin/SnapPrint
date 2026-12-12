import { Db } from 'mongodb';
import { AllowedMimeType, PhotoAsset } from '@snapprint/contracts';
import { DOCUMENT_EXPIRED_PRINT_MESSAGE, isDocumentAccessible } from '@snapprint/domain';
import {
  customerAssetFilter,
  findPhotoAssetsByIds,
  PHOTO_ASSETS_COLLECTION,
  PhotoAssetDocument,
} from './photo-asset.repository.js';

const ORDER_PIN_LEASE_MS = 60_000;

export async function pinPhotoAssetsForOrder(
  db: Db,
  studioId: string,
  sessionId: string,
  assetIds: readonly string[],
  now: Date = new Date()
): Promise<boolean> {
  const uniqueIds = Array.from(new Set(assetIds.filter(Boolean))).sort();
  if (uniqueIds.length === 0) return true;
  const pinnedIds: string[] = [];
  const col = db.collection<PhotoAssetDocument>(PHOTO_ASSETS_COLLECTION);
  const pinExpiresAt = new Date(now.getTime() + ORDER_PIN_LEASE_MS);
  try {
    for (const assetId of uniqueIds) {
      await col.updateOne(
        { studioId, sessionId, assetId, pendingOrderPinExpiresAt: { $lte: now } },
        { $set: { pendingOrderRefs: 0 }, $unset: { pendingOrderPinExpiresAt: '' } }
      );
      const updated = await col.findOneAndUpdate(
        {
          studioId,
          sessionId,
          assetId,
          ...customerAssetFilter,
          deletionStatus: { $nin: ['deleted', 'deletion_pending'] },
        },
        { $inc: { pendingOrderRefs: 1 }, $set: { pendingOrderPinExpiresAt: pinExpiresAt } },
        { returnDocument: 'after', projection: { _id: 0, assetId: 1 } }
      );
      if (!updated) {
        await unpinPhotoAssetsForOrder(db, studioId, sessionId, pinnedIds);
        return false;
      }
      pinnedIds.push(assetId);
    }
    return true;
  } catch (err) {
    await unpinPhotoAssetsForOrder(db, studioId, sessionId, pinnedIds);
    throw err;
  }
}

export async function extendOrderAssetPins(
  db: Db,
  studioId: string,
  sessionId: string,
  assetIds: readonly string[],
  now = new Date()
): Promise<boolean> {
  const result = await db.collection<PhotoAssetDocument>(PHOTO_ASSETS_COLLECTION).updateMany(
    {
      studioId,
      sessionId,
      assetId: { $in: [...assetIds] },
      pendingOrderRefs: { $gt: 0 },
      pendingOrderPinExpiresAt: { $gt: now },
      deletionStatus: { $nin: ['deleted', 'deletion_pending'] },
    },
    { $max: { pendingOrderPinExpiresAt: new Date(now.getTime() + ORDER_PIN_LEASE_MS) } }
  );
  return result.matchedCount === assetIds.length;
}

export async function unpinPhotoAssetsForOrder(
  db: Db,
  studioId: string,
  sessionId: string,
  assetIds: readonly string[]
): Promise<void> {
  const uniqueIds = Array.from(new Set(assetIds.filter(Boolean))).sort();
  if (uniqueIds.length === 0) return;
  const col = db.collection<PhotoAssetDocument>(PHOTO_ASSETS_COLLECTION);
  for (const assetId of uniqueIds) {
    await col.updateOne(
      { studioId, sessionId, assetId, pendingOrderRefs: { $gt: 0 } },
      { $inc: { pendingOrderRefs: -1 } }
    );
  }
}

export async function claimSessionAssetForDeletion(
  db: Db,
  studioId: string,
  sessionId: string,
  assetId: string,
  now: Date = new Date()
): Promise<{ status: 'claimed'; doc: PhotoAssetDocument } | { status: 'busy' | 'not_found' }> {
  const col = db.collection<PhotoAssetDocument>(PHOTO_ASSETS_COLLECTION);
  const claimed = await col.findOneAndDelete(
    {
      studioId,
      sessionId,
      assetId,
      ...customerAssetFilter,
      $or: [
        { pendingOrderRefs: { $exists: false } },
        { pendingOrderRefs: { $lte: 0 } },
        { pendingOrderPinExpiresAt: { $lte: now } },
      ],
    },
    { projection: { _id: 0 } }
  );
  if (claimed) return { status: 'claimed', doc: claimed };
  const existing = await col.findOne(
    { studioId, sessionId, assetId },
    { projection: { _id: 0, assetId: 1 } }
  );
  return { status: existing ? 'busy' : 'not_found' };
}

export async function restoreClaimedSessionAsset(db: Db, doc: PhotoAssetDocument): Promise<void> {
  try {
    await db.collection<PhotoAssetDocument>(PHOTO_ASSETS_COLLECTION).insertOne(doc);
  } catch (err) {
    if ((err as { code?: number } | null)?.code !== 11000) throw err;
  }
}

export async function resolveItemsWithMeta<T extends { assetId: string }>(
  db: Db,
  studioId: string,
  sessionId: string,
  items: readonly T[]
): Promise<Array<{
  config: T;
  filename: string;
  mimeType: AllowedMimeType;
  documentPageCount: number;
  hasReliablePhysicalSize?: boolean;
  physicalWidthMm?: number;
  physicalHeightMm?: number;
  asset: PhotoAsset;
}> | null> {
  const assetIds = Array.from(new Set(items.map((i) => i.assetId)));
  const assetMap = await findPhotoAssetsByIds(db, studioId, sessionId, assetIds);
  const result = [];
  for (const item of items) {
    const asset = assetMap.get(item.assetId);
    if (!asset) return null;
    result.push({
      config: item,
      filename: asset.originalFilename,
      mimeType: asset.mimeType,
      documentPageCount: asset.pageCount || 1,
      hasReliablePhysicalSize: asset.hasReliablePhysicalSize,
      physicalWidthMm: asset.physicalWidthMm,
      physicalHeightMm: asset.physicalHeightMm,
      asset,
    });
  }
  return result;
}

export async function resolveAccessibleOrderItems<T extends { assetId: string }>(
  db: Db,
  studioId: string,
  sessionId: string,
  items: readonly T[],
  now: Date = new Date()
): Promise<
  | { ok: true; items: NonNullable<Awaited<ReturnType<typeof resolveItemsWithMeta<T>>>> }
  | { ok: false; error: { status: number; code: string; message: string } }
> {
  const itemsWithMeta = await resolveItemsWithMeta(db, studioId, sessionId, items);
  if (!itemsWithMeta) {
    return {
      ok: false,
      error: { status: 404, code: 'ASSET_NOT_FOUND', message: 'Asset not found.' },
    };
  }
  if (itemsWithMeta.some((item) => !isDocumentAccessible(item.asset, now))) {
    return {
      ok: false,
      error: { status: 410, code: 'DOCUMENT_EXPIRED', message: DOCUMENT_EXPIRED_PRINT_MESSAGE },
    };
  }
  return { ok: true, items: itemsWithMeta };
}
