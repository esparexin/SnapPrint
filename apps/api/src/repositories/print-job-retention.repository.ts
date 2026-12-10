import { Db } from 'mongodb';
import { CustomPaperSize, OrderRecord, PrintJobPaperSizeMeta } from '@snapprint/contracts';
import { DOCUMENT_EXPIRED_PRINT_MESSAGE, isDocumentAccessible } from '@snapprint/domain';
import {
  findPhotoAssetByStudioAndAssetId,
  findPhotoAssetsByStudioAndAssetIds,
} from './photo-asset.repository.js';
import {
  findPrintJobById,
  PRINT_JOBS_COLLECTION,
  PrintJobDocument,
} from './print-job.repository.js';
import { recordOrderDocumentExpiredAudit } from './order-retention.repository.js';

export function toPaperSizeMeta(c: CustomPaperSize): PrintJobPaperSizeMeta {
  const factor = c.unit === 'in' ? 25.4 : c.unit === 'cm' ? 10 : 1;
  return {
    name: c.name,
    widthMm: Number((c.width * factor).toFixed(2)),
    heightMm: Number((c.height * factor).toFixed(2)),
  };
}

export async function reconcileExpiredPrintJobsForAsset(
  db: Db,
  studioId: string,
  assetId: string,
  now: Date = new Date()
): Promise<number> {
  const res = await db.collection<PrintJobDocument>(PRINT_JOBS_COLLECTION).updateMany(
    { studioId, assetId, status: { $in: ['pending', 'stalled'] } },
    {
      $set: {
        status: 'failed',
        errorMessage: DOCUMENT_EXPIRED_PRINT_MESSAGE,
        updatedAt: now,
      },
      $unset: { claimedByDeviceId: '', claimedAt: '', leaseExpiresAt: '' },
    }
  );
  return res.modifiedCount;
}

export async function failClaimedExpiredPrintJob(
  db: Db,
  studioId: string,
  jobId: string,
  now: Date = new Date()
): Promise<boolean> {
  const res = await db.collection<PrintJobDocument>(PRINT_JOBS_COLLECTION).updateOne(
    { studioId, jobId, status: 'processing' },
    {
      $set: {
        status: 'failed',
        errorMessage: DOCUMENT_EXPIRED_PRINT_MESSAGE,
        updatedAt: now,
      },
      $unset: { claimedByDeviceId: '', claimedAt: '', leaseExpiresAt: '' },
    }
  );
  return res.modifiedCount > 0;
}

export async function findExpiredOrderAssetIds(
  db: Db,
  studioId: string,
  items: ReadonlyArray<{
    assetId: string;
    isDeleted?: boolean;
    expiresAt?: Date | string;
    uploadedAt?: Date | string;
  }>,
  now: Date = new Date()
): Promise<Set<string>> {
  const assetMap = await findPhotoAssetsByStudioAndAssetIds(
    db,
    studioId,
    items.map((i) => i.assetId)
  );
  const expired = new Set<string>();
  for (const item of items) {
    const asset = assetMap.get(item.assetId);
    if (asset) {
      if (!isDocumentAccessible(asset, now)) expired.add(item.assetId);
    } else if (item.isDeleted || (item.expiresAt && !isDocumentAccessible(item, now))) {
      expired.add(item.assetId);
    }
  }
  return expired;
}

export async function filterAndReconcileExpiredDispatchItems<T extends { assetId: string }>(
  db: Db,
  studioId: string,
  orderId: string,
  items: readonly T[],
  now: Date = new Date()
): Promise<T[]> {
  const expiredAssetIds = await findExpiredOrderAssetIds(db, studioId, items, now);
  if (expiredAssetIds.size > 0) {
    for (const assetId of expiredAssetIds) {
      await reconcileExpiredPrintJobsForAsset(db, studioId, assetId, now);
      await recordOrderDocumentExpiredAudit(db, studioId, orderId, assetId, now);
    }
  }
  return items.filter((item) => !expiredAssetIds.has(item.assetId));
}

export async function enforceOrderItemsNotExpiredForPrint(
  db: Db,
  studioId: string,
  order: Pick<OrderRecord, 'orderId' | 'items'>,
  now: Date = new Date()
): Promise<
  { allowed: true } | { allowed: false; statusCode: 410; code: 'DOCUMENT_EXPIRED'; message: string }
> {
  const expiredAssets = await findExpiredOrderAssetIds(db, studioId, order.items, now);
  if (expiredAssets.size === 0) return { allowed: true };
  for (const assetId of expiredAssets) {
    await reconcileExpiredPrintJobsForAsset(db, studioId, assetId, now);
    await recordOrderDocumentExpiredAudit(db, studioId, order.orderId, assetId, now);
  }
  return {
    allowed: false,
    statusCode: 410,
    code: 'DOCUMENT_EXPIRED',
    message: DOCUMENT_EXPIRED_PRINT_MESSAGE,
  };
}

export async function checkJobAssetAccessible(
  db: Db,
  studioId: string,
  orderId: string,
  assetId: string,
  requireRecord: boolean = false
): Promise<
  | { ok: true; storageKey?: string }
  | { ok: false; statusCode: 404 | 410; code: string; message: string }
> {
  const asset = await findPhotoAssetByStudioAndAssetId(db, studioId, assetId);
  if (!asset) {
    return requireRecord
      ? {
          ok: false,
          statusCode: 404,
          code: 'ASSET_NOT_FOUND',
          message: 'Document asset not found.',
        }
      : { ok: true };
  }
  const now = new Date();
  if (!isDocumentAccessible(asset, now)) {
    await reconcileExpiredPrintJobsForAsset(db, studioId, assetId, now);
    await recordOrderDocumentExpiredAudit(db, studioId, orderId, assetId, now);
    return {
      ok: false,
      statusCode: 410,
      code: 'DOCUMENT_EXPIRED',
      message: DOCUMENT_EXPIRED_PRINT_MESSAGE,
    };
  }
  return { ok: true, storageKey: asset.storageKey };
}

export async function loadVerifiedJobStorageKey(
  db: Db,
  studioId: string,
  jobId: string,
  deviceId: string,
  verifyAccess: (
    db: Db,
    studioId: string,
    orderId: string
  ) => Promise<{ allowed: boolean; code?: string; message?: string }>
): Promise<
  | { ok: true; storageKey: string; filename: string }
  | { ok: false; statusCode: 403 | 404 | 410; code: string; message: string }
> {
  const job = await findPrintJobById(db, studioId, jobId);
  if (!job)
    return { ok: false, statusCode: 404, code: 'JOB_NOT_FOUND', message: 'Print job not found.' };
  if (job.claimedByDeviceId && job.claimedByDeviceId !== deviceId) {
    return {
      ok: false,
      statusCode: 403,
      code: 'JOB_CLAIM_CONFLICT',
      message: 'Print job lease is claimed by another device.',
    };
  }
  const access = await verifyAccess(db, studioId, job.orderId);
  if (!access.allowed) {
    return {
      ok: false,
      statusCode: 403,
      code: access.code ?? 'FORBIDDEN',
      message: access.message ?? 'Access denied.',
    };
  }
  const res = await checkJobAssetAccessible(db, studioId, job.orderId, job.assetId, true);
  if (!res.ok || !res.storageKey) {
    return {
      ok: false,
      statusCode: res.ok ? 404 : res.statusCode,
      code: res.ok ? 'ASSET_NOT_FOUND' : res.code,
      message: res.ok ? 'Document asset not found.' : res.message,
    };
  }
  return { ok: true, storageKey: res.storageKey, filename: job.filename };
}
