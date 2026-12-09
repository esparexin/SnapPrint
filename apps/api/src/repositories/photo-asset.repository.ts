import { Db } from 'mongodb';
import { AllowedMimeType, PhotoAsset, PhotoAssetSchema } from '@snapprint/contracts';

export const PHOTO_ASSETS_COLLECTION = 'photo_assets';

export interface PhotoAssetDocument {
  assetId: string;
  studioId: string;
  sessionId: string;
  originalFilename: string;
  mimeType: AllowedMimeType;
  fileSizeBytes: number;
  widthPx?: number | null;
  heightPx?: number | null;
  dpiX?: number | null;
  dpiY?: number | null;
  hasReliablePhysicalSize?: boolean | null;
  physicalWidthMm?: number | null;
  physicalHeightMm?: number | null;
  pageCount?: number | null;
  storageKey: string;
  createdAt: Date;
}

export function toPhotoAssetContract(doc: PhotoAssetDocument): PhotoAsset {
  return PhotoAssetSchema.parse({
    assetId: doc.assetId,
    studioId: doc.studioId,
    sessionId: doc.sessionId,
    originalFilename: doc.originalFilename,
    mimeType: doc.mimeType,
    fileSizeBytes: doc.fileSizeBytes,
    widthPx: doc.widthPx ?? undefined,
    heightPx: doc.heightPx ?? undefined,
    dpiX: doc.dpiX ?? undefined,
    dpiY: doc.dpiY ?? undefined,
    hasReliablePhysicalSize: doc.hasReliablePhysicalSize ?? undefined,
    physicalWidthMm: doc.physicalWidthMm ?? undefined,
    physicalHeightMm: doc.physicalHeightMm ?? undefined,
    pageCount: doc.pageCount ?? undefined,
    storageKey: doc.storageKey,
    createdAt:
      doc.createdAt instanceof Date
        ? doc.createdAt.toISOString()
        : new Date(doc.createdAt).toISOString(),
  });
}

export async function createPhotoAssetRecord(db: Db, asset: PhotoAsset): Promise<PhotoAsset> {
  const parsed = PhotoAssetSchema.parse(asset);
  const now = new Date(parsed.createdAt);

  const doc: PhotoAssetDocument = {
    assetId: parsed.assetId,
    studioId: parsed.studioId,
    sessionId: parsed.sessionId,
    originalFilename: parsed.originalFilename,
    mimeType: parsed.mimeType,
    fileSizeBytes: parsed.fileSizeBytes,
    storageKey: parsed.storageKey,
    createdAt: Number.isNaN(now.getTime()) ? new Date() : now,
    ...(parsed.widthPx !== undefined ? { widthPx: parsed.widthPx } : {}),
    ...(parsed.heightPx !== undefined ? { heightPx: parsed.heightPx } : {}),
    ...(parsed.dpiX !== undefined ? { dpiX: parsed.dpiX } : {}),
    ...(parsed.dpiY !== undefined ? { dpiY: parsed.dpiY } : {}),
    ...(parsed.hasReliablePhysicalSize !== undefined
      ? { hasReliablePhysicalSize: parsed.hasReliablePhysicalSize }
      : {}),
    ...(parsed.physicalWidthMm !== undefined ? { physicalWidthMm: parsed.physicalWidthMm } : {}),
    ...(parsed.physicalHeightMm !== undefined ? { physicalHeightMm: parsed.physicalHeightMm } : {}),
    ...(parsed.pageCount !== undefined ? { pageCount: parsed.pageCount } : {}),
  };

  await db.collection<PhotoAssetDocument>(PHOTO_ASSETS_COLLECTION).insertOne(doc);
  return toPhotoAssetContract(doc);
}

export async function findPhotoAssetById(
  db: Db,
  studioId: string,
  sessionId: string,
  assetId: string
): Promise<PhotoAsset | null> {
  const doc = await db
    .collection<PhotoAssetDocument>(PHOTO_ASSETS_COLLECTION)
    .findOne({ studioId, sessionId, assetId }, { projection: { _id: 0 } });

  return doc ? toPhotoAssetContract(doc) : null;
}

export async function findPhotoAssetsByIds(
  db: Db,
  studioId: string,
  sessionId: string,
  assetIds: string[]
): Promise<Map<string, PhotoAsset>> {
  if (assetIds.length === 0) return new Map();

  const docs = await db
    .collection<PhotoAssetDocument>(PHOTO_ASSETS_COLLECTION)
    .find({ studioId, sessionId, assetId: { $in: assetIds } }, { projection: { _id: 0 } })
    .toArray();

  const map = new Map<string, PhotoAsset>();
  for (const doc of docs) {
    map.set(doc.assetId, toPhotoAssetContract(doc));
  }
  return map;
}

export async function listPhotoAssetsBySession(
  db: Db,
  studioId: string,
  sessionId: string
): Promise<PhotoAsset[]> {
  const docs = await db
    .collection<PhotoAssetDocument>(PHOTO_ASSETS_COLLECTION)
    .find({ studioId, sessionId }, { projection: { _id: 0 } })
    .sort({ createdAt: 1 })
    .toArray();

  return docs.map(toPhotoAssetContract);
}

export async function countPhotoAssetsBySession(
  db: Db,
  studioId: string,
  sessionId: string
): Promise<number> {
  return db
    .collection<PhotoAssetDocument>(PHOTO_ASSETS_COLLECTION)
    .countDocuments({ studioId, sessionId });
}

export async function deletePhotoAssetRecord(
  db: Db,
  studioId: string,
  sessionId: string,
  assetId: string
): Promise<boolean> {
  const result = await db
    .collection<PhotoAssetDocument>(PHOTO_ASSETS_COLLECTION)
    .deleteOne({ studioId, sessionId, assetId });

  return result.deletedCount > 0;
}

export async function findPhotoAssetByStudioAndAssetId(
  db: Db,
  studioId: string,
  assetId: string
): Promise<PhotoAsset | null> {
  const doc = await db
    .collection<PhotoAssetDocument>(PHOTO_ASSETS_COLLECTION)
    .findOne({ studioId, assetId }, { projection: { _id: 0 } });

  return doc ? toPhotoAssetContract(doc) : null;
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
}> | null> {
  const assetIds = Array.from(new Set(items.map((i) => i.assetId)));
  const assetMap = await findPhotoAssetsByIds(db, studioId, sessionId, assetIds);
  const result: Array<{
    config: T;
    filename: string;
    mimeType: AllowedMimeType;
    documentPageCount: number;
    hasReliablePhysicalSize?: boolean;
    physicalWidthMm?: number;
    physicalHeightMm?: number;
  }> = [];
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
    });
  }
  return result;
}
