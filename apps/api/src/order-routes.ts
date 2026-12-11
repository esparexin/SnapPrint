import { FastifyPluginAsync, FastifyReply } from 'fastify';
import { Db } from 'mongodb';
import { OrderRecordSchema, OrderSubmissionRequestSchema } from '@snapprint/contracts';
import { collectOmittedPageSelectionAssetIds } from '@snapprint/domain';
import { authenticateCustomerSession, verifyStudioSessionOwnership } from './asset-auth.js';
import { AppConfig, loadConfig } from './config.js';
import { getDb } from './db.js';
import { operatorOrderRoutes } from './order-routes-operator.js';
import { resolveCustomerOrderStatusView } from './order-status-sync-helper.js';
import { executeCustomerOrderSubmission } from './order-submission-helper.js';
import type { PaymentGatewayService } from './payment/gateway-service.js';
import { findOrderBySessionAndId } from './repositories/order.repository.js';
import { enrichOrderWithAssetRetention } from './repositories/order-retention.repository.js';
import { checkStudioCheckoutAvailability } from './repositories/subscription.repository.js';
import { getStorageService, StorageService } from './storage/storage-service.js';
import { registerCustomerOrderQuoteRoute } from './order-quote-route.js';

export interface OrderRouteOptions {
  db?: Db;
  config?: AppConfig;
  storage?: StorageService;
  gateway?: PaymentGatewayService;
}

const sendError = (reply: FastifyReply, status: number, code: string, message: string) =>
  reply.status(status).send({ statusCode: status, code, message });

export const orderRoutes: FastifyPluginAsync<OrderRouteOptions> = async (app, opts) => {
  const config = opts?.config ?? loadConfig();
  const getEffectiveDb = (): Db => opts?.db ?? getDb();
  const getEffectiveStorage = (): StorageService => opts?.storage ?? getStorageService();

  await app.register(operatorOrderRoutes, { db: opts?.db, storage: opts?.storage });
  await registerCustomerOrderQuoteRoute(app, config, getEffectiveDb);

  app.post<{ Params: { slug: string; sessionId: string } }>(
    '/public/studios/:slug/sessions/:sessionId/orders',
    async (request, reply) => {
      const session = authenticateCustomerSession(request, reply, config.sessionSecret);
      if (!session) return;

      const db = getEffectiveDb();
      const studio = await verifyStudioSessionOwnership(
        db,
        request.params.slug,
        session.studioId,
        reply
      );
      if (!studio) return;

      const avail = await checkStudioCheckoutAvailability(db, studio);
      if (!avail.allowed) {
        return sendError(reply, 403, avail.reason, avail.reason);
      }

      const omittedPageSelectionAssetIds = collectOmittedPageSelectionAssetIds(request.body);
      const bodyResult = OrderSubmissionRequestSchema.safeParse(request.body);
      if (!bodyResult.success) {
        return sendError(reply, 400, 'VALIDATION_ERROR', 'Invalid payload.');
      }

      const result = await executeCustomerOrderSubmission({
        db,
        storage: bodyResult.data.smartPaperLayout ? getEffectiveStorage() : undefined,
        log: app.log,
        studio,
        sessionId: session.sessionId,
        payload: bodyResult.data,
        omittedPageSelectionAssetIds,
      });
      if (!result.ok) {
        return sendError(reply, result.status, result.code, result.message);
      }
      return reply.status(result.status).send(OrderRecordSchema.parse(result.order));
    }
  );

  app.get<{ Params: { slug: string; sessionId: string; orderId: string } }>(
    '/public/studios/:slug/sessions/:sessionId/orders/:orderId',
    async (request, reply) => {
      const session = authenticateCustomerSession(request, reply, config.sessionSecret);
      if (!session) return;

      const db = getEffectiveDb();
      const order = await findOrderBySessionAndId(
        db,
        session.studioId,
        session.sessionId,
        request.params.orderId
      );
      if (!order) return sendError(reply, 404, 'ORDER_NOT_FOUND', 'Order was not found.');

      const view = await resolveCustomerOrderStatusView(
        db,
        session.studioId,
        order,
        config,
        opts?.gateway
      );
      const enrichedView = await enrichOrderWithAssetRetention(db, session.studioId, view);
      return reply.status(200).send(OrderRecordSchema.parse(enrichedView));
    }
  );
};
