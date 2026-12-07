import { randomBytes } from 'node:crypto';
import { FastifyPluginAsync } from 'fastify';
import { Db } from 'mongodb';
import { DocumentDeletionResponseSchema, OrderAuditEvent } from '@snapprint/contracts';
import { canAuthorizePrint, canDeleteOrderDocument } from '@snapprint/domain';
import { getDb } from './db.js';
import { requireStudioPermission } from './plugins/authorization.js';
import { findOrderById, markOrderDocumentDeleted } from './repositories/order.repository.js';
import {
  findPhotoAssetById,
  findPhotoAssetByStudioAndAssetId,
} from './repositories/photo-asset.repository.js';
import {
  deleteAssetIfUnreferenced,
  purgeCompletedOrderAssets,
} from './repositories/photo-asset-cleanup.repository.js';
import { findStudioById } from './repositories/studio.repository.js';
import { getStorageService, StorageService } from './storage/storage-service.js';

export interface OperatorDocumentRouteOptions {
  db?: Db;
  storage?: StorageService;
}

type ErrReply = { status: (code: number) => { send: (body: unknown) => unknown } };

function sendErr(reply: ErrReply, statusCode: number, code: string, message: string) {
  return reply.status(statusCode).send({ statusCode, code, message });
}

async function resolveOrderAndItem(
  db: Db,
  reply: ErrReply,
  studioId: string,
  orderId: string,
  assetId: string
) {
  const order = await findOrderById(db, studioId, orderId);
  if (!order) {
    sendErr(reply, 404, 'ORDER_NOT_FOUND', 'Order was not found.');
    return null;
  }
  const orderItem = order.items.find((item) => item.assetId === assetId);
  if (!orderItem) {
    sendErr(reply, 404, 'ASSET_NOT_FOUND', 'Document asset does not belong to this order.');
    return null;
  }
  return { order, orderItem };
}

export const operatorDocumentRoutes: FastifyPluginAsync<OperatorDocumentRouteOptions> = async (
  app,
  opts
) => {
  const getEffectiveDb = (): Db => opts?.db ?? getDb();
  const getEffectiveStorage = (): StorageService => opts?.storage ?? getStorageService();

  // Operator Document Access: Secure Authorized Stream for Physical Printing
  app.get<{ Params: { studioId: string; orderId: string; assetId: string } }>(
    '/studios/:studioId/orders/:orderId/documents/:assetId/download',
    { preHandler: [requireStudioPermission('view_orders', getEffectiveDb)] },
    async (request, reply) => {
      const db = getEffectiveDb();
      const studioId = request.studioId!;
      const { orderId, assetId } = request.params;

      const resolved = await resolveOrderAndItem(db, reply, studioId, orderId, assetId);
      if (!resolved) return reply;
      const { order, orderItem } = resolved;

      if (orderItem.isDeleted) {
        return sendErr(reply, 410, 'DOCUMENT_DELETED', 'Preview unavailable — document deleted');
      }

      const studio = await findStudioById(db, studioId);
      const paymentPolicy = studio?.settings.paymentPolicy ?? 'payment_required';
      const hasOverride =
        request.operator?.role === 'studio_owner' || request.operator?.role === 'platform_admin';
      const authResult = canAuthorizePrint({
        orderPaymentStatus: order.paymentStatus ?? 'UNPAID',
        paymentPolicy,
        hasOverridePermission: hasOverride,
      });

      if (!authResult.allowed) {
        return sendErr(
          reply,
          403,
          authResult.reason ?? 'PAYMENT_REQUIRED',
          'Payment is required before downloading order documents.'
        );
      }

      const asset =
        (await findPhotoAssetById(db, studioId, order.sessionId, assetId)) ??
        (await findPhotoAssetByStudioAndAssetId(db, studioId, assetId));
      if (!asset) {
        return sendErr(reply, 404, 'ASSET_NOT_FOUND', 'Document asset record was not found.');
      }

      const item = await getEffectiveStorage().get(asset.storageKey);
      if (!item) {
        return sendErr(
          reply,
          404,
          'FILE_NOT_FOUND',
          'Asset binary was not found in private storage.'
        );
      }

      const rawName = (asset.originalFilename || 'document.pdf').replace(/[\r\n]/g, '_');
      const asciiName = rawName.replace(/[^\x20-\x7e]|["\\]/g, '_');
      const disposition = `inline; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(rawName)}`;
      return reply
        .header('Content-Type', item.mimeType)
        .header('Cache-Control', 'private, no-store')
        .header('Content-Disposition', disposition)
        .send(Buffer.from(item.data));
    }
  );

  // Operator Document Deletion: Gated strictly to completed orders post-handover
  app.delete<{ Params: { studioId: string; orderId: string; assetId: string } }>(
    '/studios/:studioId/orders/:orderId/documents/:assetId',
    { preHandler: [requireStudioPermission('manage_order_status', getEffectiveDb)] },
    async (request, reply) => {
      const db = getEffectiveDb();
      const studioId = request.studioId!;
      const { orderId, assetId } = request.params;

      const resolved = await resolveOrderAndItem(db, reply, studioId, orderId, assetId);
      if (!resolved) return reply;
      const { order, orderItem } = resolved;

      const deletionCheck = canDeleteOrderDocument(order.status, orderItem.isDeleted);
      if (!deletionCheck.allowed) {
        return sendErr(
          reply,
          400,
          deletionCheck.error ?? 'DOCUMENT_DELETION_NOT_ALLOWED',
          deletionCheck.message ?? 'Document deletion is not permitted for this order.'
        );
      }

      const storage = getEffectiveStorage();
      await deleteAssetIfUnreferenced(
        db,
        storage,
        studioId,
        order.sessionId,
        assetId,
        request.log,
        orderId
      );

      const nowIso = new Date().toISOString();
      const event: OrderAuditEvent = {
        eventId: `evt_${Date.now()}_${randomBytes(4).toString('hex')}`,
        fromStatus: order.status,
        toStatus: order.status,
        operatorUserId: request.operator?.user.id,
        operatorName: request.operator?.user.name,
        timestamp: nowIso,
        action: 'document_purged',
        assetId,
        reason: 'Customer privacy document purge after verified handover',
      };

      const updated = await markOrderDocumentDeleted(db, studioId, orderId, assetId, event);
      if (!updated) {
        return sendErr(reply, 404, 'ORDER_NOT_FOUND', 'Order was not found.');
      }

      await purgeCompletedOrderAssets(
        db,
        storage,
        studioId,
        updated.sessionId,
        orderId,
        assetId,
        updated.smartPaperLayout?.layout.sources,
        updated.items.every((item) => Boolean(item.isDeleted)),
        request.log
      );

      return reply.status(200).send(
        DocumentDeletionResponseSchema.parse({
          success: true,
          orderId,
          assetId,
          deletedAt: nowIso,
        })
      );
    }
  );
};
