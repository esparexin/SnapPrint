import { Db } from 'mongodb';
import { PhotoAsset, PhotoAssetSchema } from '@snapprint/contracts';
import { calculateDocumentExpiry } from '@snapprint/domain';
import type { PhotoAssetDocument } from './photo-asset-document.js';
export type { PhotoAssetDocument } from './photo-asset-document.js';

export const PHOTO_ASSETS_COLLECTION = 'photo_assets';
export const customerAssetFilter = {
  smartPaperOutput: { $ne: true },
  pendingUpload: { $ne: true },
} as const;

function toIsoOpt(val?: Date | string | null): string | undefined {
  if (!val) return undefined;
  const d = val instanceof Date ? val : new Date(val);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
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
    createdAt: toIsoOpt(doc.createdAt) ?? new Date().toISOString(),
    expiresAt: toIsoOpt(doc.expiresAt),
    deletionStatus: doc.deletionStatus ?? undefined,
    deletedAt: toIsoOpt(doc.deletedAt),
    deletionReason: doc.deletionReason ?? undefined,
    deletionAttempts: doc.deletionAttempts ?? undefined,
    lastDeletionError: doc.lastDeletionError ?? undefined,
    nextDeletionAttemptAt: toIsoOpt(doc.nextDeletionAttemptAt),
  });
}

export async function createPhotoAssetRecord(
  db: Db,
  asset: PhotoAsset,
  flags?: Partial<
    Pick<
      PhotoAssetDocument,
      'smartPaperOutput' | 'pendingUpload' | 'uploadHash' | 'pendingUploadUntil' | 'uploadOwner'
    >
  >
): Promise<PhotoAsset> {
  const parsed = PhotoAssetSchema.parse(asset);
  const now = new Date(parsed.createdAt);
  const createdAt = Number.isNaN(now.getTime()) ? new Date() : now;
  const expiresAt = parsed.expiresAt
    ? new Date(parsed.expiresAt)
    : calculateDocumentExpiry(createdAt);

  const doc: PhotoAssetDocument = {
    assetId: parsed.assetId,
    studioId: parsed.studioId,
    sessionId: parsed.sessionId,
    originalFilename: parsed.originalFilename,
    mimeType: parsed.mimeType,
    fileSizeBytes: parsed.fileSizeBytes,
    storageKey: parsed.storageKey,
    createdAt,
    expiresAt: Number.isNaN(expiresAt.getTime()) ? calculateDocumentExpiry(createdAt) : expiresAt,
    deletionStatus: parsed.deletionStatus ?? 'active',
    deletionAttempts: parsed.deletionAttempts ?? 0,
    ...flags,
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
  assetId: string,
  customerOnly = false
): Promise<PhotoAsset | null> {
  const doc = await db
    .collection<PhotoAssetDocument>(PHOTO_ASSETS_COLLECTION)
    .findOne(
      { studioId, sessionId, assetId, ...(customerOnly ? customerAssetFilter : {}) },
      { projection: { _id: 0 } }
    );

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
    .find(
      { studioId, sessionId, assetId: { $in: assetIds }, ...customerAssetFilter },
      { projection: { _id: 0 } }
    )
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

export async function listDraftPhotoAssetsBySession(
  db: Db,
  studioId: string,
  sessionId: string
): Promise<PhotoAsset[]> {
  const orderDocs = await db
    .collection<{
      items?: Array<{ assetId?: string }>;
      smartPaperLayout?: { layout?: { sources?: Array<{ assetId: string }> } };
    }>('orders')
    .find(
      { studioId, sessionId },
      {
        projection: { _id: 0, 'items.assetId': 1, 'smartPaperLayout.layout.sources.assetId': 1 },
      }
    )
    .toArray();
  const orderedIds = Array.from(
    new Set(
      orderDocs
        .flatMap((o) => [...(o.items ?? []), ...(o.smartPaperLayout?.layout?.sources ?? [])])
        .flatMap(({ assetId }) => (assetId ? [assetId] : []))
    )
  );
  const filter = {
    studioId,
    sessionId,
    ...customerAssetFilter,
    ...(orderedIds.length ? { assetId: { $nin: orderedIds } } : {}),
  };
  const docs = await db
    .collection<PhotoAssetDocument>(PHOTO_ASSETS_COLLECTION)
    .find(filter, { projection: { _id: 0 } })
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
    .countDocuments({ studioId, sessionId, deletionStatus: { $ne: 'deleted' } });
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

export async function findPhotoAssetsByStudioAndAssetIds(
  db: Db,
  studioId: string,
  assetIds: readonly string[]
): Promise<Map<string, PhotoAsset>> {
  const uniqueIds = Array.from(new Set(assetIds.filter(Boolean)));
  if (uniqueIds.length === 0) return new Map();

  const docs = await db
    .collection<PhotoAssetDocument>(PHOTO_ASSETS_COLLECTION)
    .find({ studioId, assetId: { $in: uniqueIds } }, { projection: { _id: 0 } })
    .toArray();

  const map = new Map<string, PhotoAsset>();
  for (const doc of docs) {
    map.set(doc.assetId, toPhotoAssetContract(doc));
  }
  return map;
}

export { resolveItemsWithMeta } from './order-asset-admission.repository.js';
