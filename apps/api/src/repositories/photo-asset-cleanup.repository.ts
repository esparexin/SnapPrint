import type { FastifyBaseLogger } from 'fastify';
import { Db } from 'mongodb';
import { DEFAULT_SESSION_TTL_MINUTES } from '@snapprint/domain';
import { OrderDocument, ORDERS_COLLECTION } from './order.repository.js';
import {
  deletePhotoAssetRecord,
  findPhotoAssetById,
  findPhotoAssetByStudioAndAssetId,
  PHOTO_ASSETS_COLLECTION,
  PhotoAssetDocument,
} from './photo-asset.repository.js';
import { PRINT_JOBS_COLLECTION, PrintJobDocument } from './print-job.repository.js';
import { findSessionRecord } from './session.repository.js';
import type { StorageService } from '../storage/storage-service.js';

function orderReferencesAsset(
  order: OrderDocument,
  assetId: string,
  excludingOrderId?: string
): boolean {
  if (excludingOrderId && order.orderId === excludingOrderId) return false;
  if (order.status === 'cancelled') return false;
  const items = Array.isArray(order.items)
    ? (order.items as Array<{ assetId?: string; isDeleted?: boolean }>)
    : [];
  const inItems = items.some((item) => item.assetId === assetId && !item.isDeleted);
  if (inItems) return true;

  const sources = order.smartPaperLayout?.layout?.sources ?? [];
  const inSources = sources.some((source) => source.assetId === assetId);
  if (!inSources) return false;
  if (order.status !== 'completed') return true;
  return items.some((item) => !item.isDeleted);
}

async function hasReferencingOrderInStatus(
  db: Db,
  studioId: string,
  statuses: ReadonlyArray<'submitted' | 'processing' | 'ready' | 'completed'>,
  assetId: string,
  excludingOrderId?: string
): Promise<boolean> {
  const pageSize = 200;
  for (let skip = 0; ; skip += pageSize) {
    const batch = await db
      .collection<OrderDocument>(ORDERS_COLLECTION)
      .find(
        { studioId, status: { $in: [...statuses] } },
        { projection: { _id: 0, orderId: 1, status: 1, items: 1, smartPaperLayout: 1 } }
      )
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(pageSize)
      .toArray();
    if (batch.some((order) => orderReferencesAsset(order, assetId, excludingOrderId))) {
      return true;
    }
    if (batch.length < pageSize) return false;
  }
}

export async function isAssetSafeToDelete(
  db: Db,
  studioId: string,
  assetId: string,
  excludingOrderId?: string
): Promise<boolean> {
  const activeJob = await db
    .collection<PrintJobDocument>(PRINT_JOBS_COLLECTION)
    .findOne(
      { studioId, assetId, status: { $in: ['pending', 'processing', 'stalled'] } },
      { projection: { _id: 0, jobId: 1 } }
    );
  if (activeJob) return false;

  const [inActiveOrder, inCompletedOrder] = await Promise.all([
    hasReferencingOrderInStatus(
      db,
      studioId,
      ['submitted', 'processing', 'ready'],
      assetId,
      excludingOrderId
    ),
    hasReferencingOrderInStatus(db, studioId, ['completed'], assetId, excludingOrderId),
  ]);
  return !inActiveOrder && !inCompletedOrder;
}

export async function deleteAssetIfUnreferenced(
  db: Db,
  storage: StorageService,
  studioId: string,
  sessionId: string,
  assetId: string,
  log?: FastifyBaseLogger,
  excludingOrderId?: string
): Promise<boolean> {
  const safe = await isAssetSafeToDelete(db, studioId, assetId, excludingOrderId);
  if (!safe) return false;

  const asset =
    (await findPhotoAssetById(db, studioId, sessionId, assetId)) ??
    (await findPhotoAssetByStudioAndAssetId(db, studioId, assetId));
  if (!asset) return false;

  await deletePhotoAssetRecord(db, studioId, asset.sessionId, asset.assetId);
  const stillSafe = await isAssetSafeToDelete(db, studioId, assetId, excludingOrderId);
  if (!stillSafe) {
    await db
      .collection<PhotoAssetDocument>(PHOTO_ASSETS_COLLECTION)
      .insertOne({ ...asset, createdAt: new Date(asset.createdAt) })
      .catch(() => {});
    return false;
  }

  try {
    await storage.delete(asset.storageKey);
  } catch (error) {
    log?.error({ err: error, studioId, assetId }, 'Failed to delete unreferenced asset binary');
  }
  return true;
}

export async function cleanupExpiredOrphanPhotoAssets(
  db: Db,
  storage: StorageService,
  studioId: string,
  log?: FastifyBaseLogger,
  batchLimit = 20
): Promise<number> {
  const cutoff = new Date(Date.now() - DEFAULT_SESSION_TTL_MINUTES * 60_000);
  const candidates = await db
    .collection<PhotoAssetDocument>(PHOTO_ASSETS_COLLECTION)
    .find({ studioId, createdAt: { $lt: cutoff } }, { projection: { _id: 0 } })
    .sort({ createdAt: 1 })
    .limit(batchLimit)
    .toArray();

  let deletedCount = 0;
  const now = Date.now();
  for (const asset of candidates) {
    const session = await findSessionRecord(db, studioId, asset.sessionId);
    const sessionExpired = !session || new Date(session.expiresAt).getTime() <= now;
    if (!sessionExpired) continue;

    const deleted = await deleteAssetIfUnreferenced(
      db,
      storage,
      studioId,
      asset.sessionId,
      asset.assetId,
      log
    );
    if (deleted) deletedCount += 1;
  }
  return deletedCount;
}

export async function purgeCompletedOrderAssets(
  db: Db,
  storage: StorageService,
  studioId: string,
  sessionId: string,
  orderId: string,
  assetId: string,
  sources: ReadonlyArray<{ assetId: string }> | undefined,
  allItemsDeleted: boolean,
  log?: FastifyBaseLogger
): Promise<void> {
  await deleteAssetIfUnreferenced(db, storage, studioId, sessionId, assetId, log, orderId);
  if (allItemsDeleted && sources?.length) {
    for (const source of sources) {
      await deleteAssetIfUnreferenced(
        db,
        storage,
        studioId,
        sessionId,
        source.assetId,
        log,
        orderId
      );
    }
  }
  void cleanupExpiredOrphanPhotoAssets(db, storage, studioId, log).catch(() => {});
}
