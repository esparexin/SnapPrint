import { randomBytes } from 'node:crypto';
import { Db } from 'mongodb';
import {
  DocumentDeletionReason,
  ORDER_AUDIT_ACTIONS,
  OrderAuditEvent,
  OrderRecord,
  PhotoAsset,
} from '@snapprint/contracts';
import {
  DOCUMENT_EXPIRED_PRINT_MESSAGE,
  resolveDocumentDeletionState,
  resolveDocumentExpiryIso,
} from '@snapprint/domain';
import { OrderDocument, ORDERS_COLLECTION, toOrderContract } from './order.repository.js';
import { findPhotoAssetsByStudioAndAssetIds } from './photo-asset.repository.js';

function applyAssetRetentionToOrder(
  order: OrderRecord,
  assetMap: Map<string, PhotoAsset>,
  now: Date
): OrderRecord {
  if (!order.items.length) return order;
  const items = order.items.map((item) => {
    const asset = assetMap.get(item.assetId);
    if (!asset) {
      return item.isDeleted
        ? { ...item, deletionStatus: item.deletionStatus ?? ('deleted' as const) }
        : item;
    }
    const expiresAt = resolveDocumentExpiryIso({
      expiresAt: asset.expiresAt,
      createdAt: asset.createdAt,
    });
    const state = resolveDocumentDeletionState(
      {
        isDeleted: item.isDeleted,
        deletionStatus: asset.deletionStatus,
        expiresAt,
        createdAt: asset.createdAt,
      },
      now
    );
    return {
      ...item,
      uploadedAt: asset.createdAt,
      expiresAt,
      deletionStatus: state,
      deletionReason: asset.deletionReason ?? item.deletionReason ?? undefined,
      isDeleted: state === 'deleted',
      deletedAt: asset.deletedAt ?? item.deletedAt ?? undefined,
    };
  });
  return { ...order, items };
}

export async function enrichOrdersWithAssetRetention(
  db: Db,
  studioId: string,
  orders: readonly OrderRecord[],
  now: Date = new Date()
): Promise<OrderRecord[]> {
  if (orders.length === 0) return [];
  const assetIds = orders.flatMap((o) => o.items.map((i) => i.assetId));
  const assetMap = await findPhotoAssetsByStudioAndAssetIds(db, studioId, assetIds);
  return orders.map((order) => applyAssetRetentionToOrder(order, assetMap, now));
}

export async function enrichOrderWithAssetRetention(
  db: Db,
  studioId: string,
  order: OrderRecord,
  now: Date = new Date()
): Promise<OrderRecord> {
  const [enriched] = await enrichOrdersWithAssetRetention(db, studioId, [order], now);
  return enriched ?? order;
}

export async function reconcileOrdersForDeletedAsset(
  db: Db,
  studioId: string,
  assetId: string,
  reason: DocumentDeletionReason,
  deletedAt: Date,
  auditAction: string,
  operatorMeta?: { operatorUserId?: string; operatorName?: string; reasonText?: string }
): Promise<string[]> {
  const docs = await db
    .collection<OrderDocument>(ORDERS_COLLECTION)
    .find({ studioId, 'items.assetId': assetId }, { projection: { _id: 0 } })
    .toArray();

  const updatedOrderIds: string[] = [];
  const deletedIso = deletedAt.toISOString();

  for (const rawDoc of docs) {
    let parsed: OrderRecord;
    try {
      parsed = toOrderContract(rawDoc);
    } catch {
      continue;
    }
    if (!parsed.items.some((i) => i.assetId === assetId && !i.isDeleted)) continue;

    const updatedItems = parsed.items.map((item) =>
      item.assetId === assetId
        ? {
            ...item,
            isDeleted: true,
            deletedAt: deletedIso,
            deletionStatus: 'deleted' as const,
            deletionReason: reason,
          }
        : item
    );

    const event: OrderAuditEvent = {
      eventId: `evt_${Date.now()}_${randomBytes(4).toString('hex')}`,
      fromStatus: parsed.status,
      toStatus: parsed.status,
      operatorUserId: operatorMeta?.operatorUserId,
      operatorName: operatorMeta?.operatorName,
      timestamp: deletedIso,
      action: auditAction,
      assetId,
      reason:
        operatorMeta?.reasonText ??
        (reason === 'retention_expired'
          ? 'Automatic 24-hour document retention deletion completed.'
          : 'Customer privacy document purge after verified handover'),
    };

    const res = await db.collection<OrderDocument>(ORDERS_COLLECTION).updateOne(
      {
        studioId,
        orderId: rawDoc.orderId,
        items: { $elemMatch: { assetId, isDeleted: { $ne: true } } },
      },
      { $set: { items: updatedItems, updatedAt: deletedAt }, $push: { events: event } }
    );
    if (res.modifiedCount > 0) updatedOrderIds.push(rawDoc.orderId);
  }
  return updatedOrderIds;
}

export async function recordOrderDocumentExpiredAudit(
  db: Db,
  studioId: string,
  orderId: string,
  assetId: string,
  now: Date = new Date()
): Promise<void> {
  const doc = await db
    .collection<OrderDocument>(ORDERS_COLLECTION)
    .findOne({ studioId, orderId }, { projection: { _id: 0, status: 1, events: 1 } });
  if (!doc) return;
  const events = Array.isArray(doc.events)
    ? (doc.events as Array<{ action?: string; assetId?: string }>)
    : [];
  if (
    events.some((e) => e.action === ORDER_AUDIT_ACTIONS.DOCUMENT_EXPIRED && e.assetId === assetId)
  ) {
    return;
  }
  const event: OrderAuditEvent = {
    eventId: `evt_exp_${Date.now()}_${randomBytes(4).toString('hex')}`,
    fromStatus: doc.status,
    toStatus: doc.status,
    timestamp: now.toISOString(),
    action: ORDER_AUDIT_ACTIONS.DOCUMENT_EXPIRED,
    assetId,
    reason: DOCUMENT_EXPIRED_PRINT_MESSAGE,
  };
  await db
    .collection<OrderDocument>(ORDERS_COLLECTION)
    .updateOne({ studioId, orderId }, { $push: { events: event }, $set: { updatedAt: now } });
}

export async function hasOrderReferencingAsset(
  db: Db,
  studioId: string,
  assetId: string
): Promise<boolean> {
  const found = await db.collection<OrderDocument>(ORDERS_COLLECTION).findOne(
    {
      studioId,
      $or: [{ 'items.assetId': assetId }, { 'smartPaperLayout.layout.sources.assetId': assetId }],
    },
    { projection: { _id: 1, orderId: 1 } }
  );
  return Boolean(found);
}
