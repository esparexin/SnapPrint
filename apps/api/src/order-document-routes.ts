import { FastifyPluginAsync } from 'fastify';
import { Db } from 'mongodb';
import { DocumentDeletionResponseSchema } from '@snapprint/contracts';
import { canAccessOrderDocumentPreview, DOCUMENT_EXPIRED_PRINT_MESSAGE } from '@snapprint/domain';
import { getDb } from './db.js';
import { deleteOrderDocumentByOperator } from './document-lifecycle.js';
import { requireStudioPermission } from './plugins/authorization.js';
import { findOrderById } from './repositories/order.repository.js';
import {
  findPhotoAssetById,
  findPhotoAssetByStudioAndAssetId,
} from './repositories/photo-asset.repository.js';
import { purgeCompletedOrderAssets } from './repositories/photo-asset-cleanup.repository.js';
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

  // Operator Document Access: Dedicated Authorized Read-Only Preview Stream
  app.get<{ Params: { studioId: string; orderId: string; assetId: string } }>(
    '/studios/:studioId/orders/:orderId/documents/:assetId/preview',
    { preHandler: [requireStudioPermission('view_orders', getEffectiveDb)] },
    async (request, reply) => {
      const db = getEffectiveDb();
      const studioId = request.studioId!;
      const { orderId, assetId } = request.params;

      const resolved = await resolveOrderAndItem(db, reply, studioId, orderId, assetId);
      if (!resolved) return reply;
      const { order, orderItem } = resolved;

      const asset =
        (await findPhotoAssetById(db, studioId, order.sessionId, assetId)) ??
        (await findPhotoAssetByStudioAndAssetId(db, studioId, assetId));

      const previewCheck = canAccessOrderDocumentPreview({
        isDeleted: orderItem.isDeleted,
        deletionStatus: asset?.deletionStatus,
        expiresAt: asset?.expiresAt ?? orderItem.expiresAt,
        uploadedAt: orderItem.uploadedAt,
        createdAt: asset?.createdAt,
      });
      if (!previewCheck.allowed) {
        return reply
          .status(410)
          .header('Cache-Control', 'private, no-store')
          .send({
            statusCode: 410,
            code: previewCheck.reason,
            message:
              previewCheck.reason === 'DOCUMENT_EXPIRED'
                ? DOCUMENT_EXPIRED_PRINT_MESSAGE
                : 'Preview unavailable — document deleted',
          });
      }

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
        .header('X-Content-Type-Options', 'nosniff')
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

      const storage = getEffectiveStorage();
      const delResult = await deleteOrderDocumentByOperator({
        db,
        storage,
        studioId,
        order: resolved.order,
        assetId,
        operatorUserId: request.operator?.user.id,
        operatorName: request.operator?.user.name,
      });
      if (!delResult.ok) {
        return sendErr(reply, delResult.statusCode, delResult.code, delResult.message);
      }

      await purgeCompletedOrderAssets(
        db,
        storage,
        studioId,
        resolved.order.sessionId,
        orderId,
        assetId,
        resolved.order.smartPaperLayout?.layout.sources,
        resolved.order.items.every((item) => item.assetId === assetId || Boolean(item.isDeleted)),
        request.log
      );

      return reply.status(200).send(
        DocumentDeletionResponseSchema.parse({
          success: true,
          orderId,
          assetId,
          deletedAt: delResult.deletedAt,
        })
      );
    }
  );
};
