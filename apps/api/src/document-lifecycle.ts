import { randomBytes } from 'node:crypto';
import { Db } from 'mongodb';
import {
  DocumentDeletionReason,
  ORDER_AUDIT_ACTIONS,
  OrderAuditEvent,
  OrderRecord,
  PhotoAsset,
} from '@snapprint/contracts';
import { canDeleteOrderDocument } from '@snapprint/domain';
import { markOrderDocumentDeleted } from './repositories/order.repository.js';
import {
  hasOrderReferencingAsset,
  reconcileOrdersForDeletedAsset,
} from './repositories/order-retention.repository.js';
import {
  acquireAssetDeletionLock,
  markAssetDeletionSucceeded,
  recordAssetDeletionFailure,
} from './repositories/photo-asset-retention.repository.js';
import {
  deletePhotoAssetRecord,
  findPhotoAssetById,
  findPhotoAssetByStudioAndAssetId,
} from './repositories/photo-asset.repository.js';
import { reconcileExpiredPrintJobsForAsset } from './repositories/print-job-retention.repository.js';
import { emitStudioEvent } from './studio-events.js';
import { deleteStorageObject, StorageService } from './storage/storage-service.js';

const ASSET_DELETION_LEASE_MS = 2 * 60_000;

export async function deleteAssetPhysicallyAndReconcile(params: {
  db: Db;
  storage: StorageService;
  studioId: string;
  asset: PhotoAsset;
  reason: DocumentDeletionReason;
  auditAction: string;
  holderId: string;
  now?: Date;
  operatorMeta?: { operatorUserId?: string; operatorName?: string; reasonText?: string };
}): Promise<
  | { ok: true; deletedAt: Date; outcome: 'deleted' | 'not_found' }
  | {
      ok: false;
      statusCode: 409 | 502;
      code: 'DELETION_IN_PROGRESS' | 'STORAGE_DELETION_FAILED';
      outcome?: 'transient_failure' | 'permanent_failure';
      message: string;
    }
> {
  const now = params.now ?? new Date();
  const leaseUntil = new Date(now.getTime() + ASSET_DELETION_LEASE_MS);
  const locked = await acquireAssetDeletionLock(
    params.db,
    params.studioId,
    params.asset.assetId,
    params.holderId,
    leaseUntil,
    now
  );
  if (!locked) {
    return {
      ok: false,
      statusCode: 409,
      code: 'DELETION_IN_PROGRESS',
      message: 'Document deletion is currently in progress. Please retry shortly.',
    };
  }

  const storageRes = await deleteStorageObject(params.storage, locked.storageKey);
  if (storageRes.outcome === 'deleted' || storageRes.outcome === 'not_found') {
    await markAssetDeletionSucceeded(
      params.db,
      params.studioId,
      locked.assetId,
      params.reason,
      now
    );
    const updatedOrderIds = await reconcileOrdersForDeletedAsset(
      params.db,
      params.studioId,
      locked.assetId,
      params.reason,
      now,
      params.auditAction,
      params.operatorMeta
    );
    await reconcileExpiredPrintJobsForAsset(params.db, params.studioId, locked.assetId, now);
    for (const orderId of updatedOrderIds) {
      emitStudioEvent({ type: 'order.status_changed', studioId: params.studioId, orderId });
    }
    return { ok: true, deletedAt: now, outcome: storageRes.outcome };
  }

  await recordAssetDeletionFailure(
    params.db,
    params.studioId,
    locked.assetId,
    storageRes.outcome,
    storageRes.errorMessage || 'Storage deletion failed',
    now
  );
  return {
    ok: false,
    statusCode: 502,
    code: 'STORAGE_DELETION_FAILED',
    outcome: storageRes.outcome,
    message: storageRes.errorMessage || 'Failed to delete document binary from storage.',
  };
}

export async function deleteOrderDocumentByOperator(params: {
  db: Db;
  storage: StorageService;
  studioId: string;
  order: OrderRecord;
  assetId: string;
  operatorUserId?: string;
  operatorName?: string;
  now?: Date;
}): Promise<
  { ok: true; deletedAt: string } | { ok: false; statusCode: number; code: string; message: string }
> {
  const { db, storage, studioId, order, assetId } = params;
  const orderItem = order.items.find((i) => i.assetId === assetId);
  if (!orderItem) {
    return {
      ok: false,
      statusCode: 404,
      code: 'ASSET_NOT_FOUND',
      message: 'Document asset does not belong to this order.',
    };
  }

  const deletionCheck = canDeleteOrderDocument(order.status, orderItem.isDeleted);
  if (!deletionCheck.allowed) {
    return {
      ok: false,
      statusCode: 400,
      code: deletionCheck.error ?? 'DOCUMENT_DELETION_NOT_ALLOWED',
      message: deletionCheck.message ?? 'Document deletion is not permitted for this order.',
    };
  }

  const now = params.now ?? new Date();
  const asset =
    (await findPhotoAssetById(db, studioId, order.sessionId, assetId)) ??
    (await findPhotoAssetByStudioAndAssetId(db, studioId, assetId));

  if (asset) {
    if (asset.deletionStatus === 'deleted') {
      await reconcileOrdersForDeletedAsset(
        db,
        studioId,
        assetId,
        asset.deletionReason ?? 'manual_operator_delete',
        asset.deletedAt ? new Date(asset.deletedAt) : now,
        ORDER_AUDIT_ACTIONS.DOCUMENT_PURGED,
        { operatorUserId: params.operatorUserId, operatorName: params.operatorName }
      );
      return {
        ok: false,
        statusCode: 400,
        code: 'DOCUMENT_ALREADY_DELETED',
        message: 'Document has already been deleted.',
      };
    }

    const res = await deleteAssetPhysicallyAndReconcile({
      db,
      storage,
      studioId,
      asset,
      reason: 'manual_operator_delete',
      auditAction: ORDER_AUDIT_ACTIONS.DOCUMENT_PURGED,
      holderId: `manual_${randomBytes(4).toString('hex')}`,
      now,
      operatorMeta: { operatorUserId: params.operatorUserId, operatorName: params.operatorName },
    });
    if (!res.ok) {
      return { ok: false, statusCode: res.statusCode, code: res.code, message: res.message };
    }
    return { ok: true, deletedAt: res.deletedAt.toISOString() };
  }

  const nowIso = now.toISOString();
  const event: OrderAuditEvent = {
    eventId: `evt_${Date.now()}_${randomBytes(4).toString('hex')}`,
    fromStatus: order.status,
    toStatus: order.status,
    operatorUserId: params.operatorUserId,
    operatorName: params.operatorName,
    timestamp: nowIso,
    action: ORDER_AUDIT_ACTIONS.DOCUMENT_PURGED,
    assetId,
    reason: 'Customer privacy document purge after verified handover',
  };
  const updated = await markOrderDocumentDeleted(db, studioId, order.orderId, assetId, event);
  if (!updated) {
    return { ok: false, statusCode: 404, code: 'ORDER_NOT_FOUND', message: 'Order was not found.' };
  }
  return { ok: true, deletedAt: nowIso };
}

export async function deleteCustomerSessionAsset(params: {
  db: Db;
  storage: StorageService;
  studioId: string;
  sessionId: string;
  asset: PhotoAsset;
}): Promise<{ ok: true } | { ok: false; statusCode: number; code: string; message: string }> {
  const { db, storage, studioId, sessionId, asset } = params;
  if (await hasOrderReferencingAsset(db, studioId, asset.assetId)) {
    return {
      ok: false,
      statusCode: 409,
      code: 'ASSET_IN_ORDER',
      message:
        'Documents already attached to a submitted order cannot be removed from the session.',
    };
  }
  const storageRes = await deleteStorageObject(storage, asset.storageKey);
  if (storageRes.outcome === 'transient_failure' || storageRes.outcome === 'permanent_failure') {
    return {
      ok: false,
      statusCode: 502,
      code: 'STORAGE_DELETION_FAILED',
      message: storageRes.errorMessage || 'Failed to delete document binary from storage.',
    };
  }
  await deletePhotoAssetRecord(db, studioId, sessionId, asset.assetId);
  return { ok: true };
}
