import { Db } from 'mongodb';
import { AllowedMimeType, PhotoAsset } from '@snapprint/contracts';
import { DOCUMENT_EXPIRED_PRINT_MESSAGE, isDocumentAccessible } from '@snapprint/domain';
import { findPhotoAssetsByIds } from './photo-asset.repository.js';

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
