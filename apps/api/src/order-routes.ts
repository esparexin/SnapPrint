import { randomUUID } from 'node:crypto';
import { FastifyPluginAsync, FastifyReply } from 'fastify';
import { Db } from 'mongodb';
import { OrderRecordSchema, OrderSubmissionRequestSchema } from '@snapprint/contracts';
import type { PricingMatrix } from '@snapprint/domain';
import { authenticateCustomerSession, verifyStudioSessionOwnership } from './asset-auth.js';
import { AppConfig, loadConfig } from './config.js';
import { getDb } from './db.js';
import { operatorOrderRoutes } from './order-routes-operator.js';
import { resolveCustomerOrderStatusView } from './order-status-sync-helper.js';
import type { PaymentGatewayService } from './payment/gateway-service.js';
import {
  findOrderBySessionAndId,
  findOrderByStudioAndIdempotency,
} from './repositories/order.repository.js';
import { checkStudioCheckoutAvailability } from './repositories/subscription.repository.js';
import { prepareOrderAdmission } from './repositories/printer-allowance.repository.js';
import { getStorageService, StorageService } from './storage/storage-service.js';
import { emitOrderCreatedEvent } from './studio-events.js';
import { SmartPaperOrderError } from './smart-paper-order.js';
import { submitCustomerOrder } from './order-submission-helper.js';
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

  // Register operator queue routes
  await app.register(operatorOrderRoutes, { db: opts?.db, storage: opts?.storage });

  await registerCustomerOrderQuoteRoute(app, config, getEffectiveDb);

  // 2. Submit Document Print Order (Idempotent)
  app.post<{ Params: { slug: string; sessionId: string } }>(
    '/public/studios/:slug/sessions/:sessionId/orders',
    async (request, reply) => {
      const session = authenticateCustomerSession(request, reply, config.sessionSecret);
      if (!session) return;

      const db = getEffectiveDb();
      const { slug } = request.params;
      const studio = await verifyStudioSessionOwnership(db, slug, session.studioId, reply);
      if (!studio) return;

      const avail = await checkStudioCheckoutAvailability(db, studio);
      if (!avail.allowed) {
        return sendError(reply, 403, avail.reason, avail.reason);
      }

      const bodyResult = OrderSubmissionRequestSchema.safeParse(request.body);
      if (!bodyResult.success) {
        return sendError(reply, 400, 'VALIDATION_ERROR', 'Invalid payload.');
      }

      const existing = await findOrderByStudioAndIdempotency(
        db,
        studio.id,
        bodyResult.data.idempotencyKey
      );
      if (existing) {
        return reply.status(200).send(OrderRecordSchema.parse(existing));
      }

      const admission = await prepareOrderAdmission(
        db,
        studio.id,
        session.sessionId,
        bodyResult.data.items,
        studio.settings.printRates,
        undefined,
        Boolean(bodyResult.data.smartPaperLayout)
      );
      if (admission.error) {
        return sendError(
          reply,
          admission.error.status,
          admission.error.code,
          admission.error.message
        );
      }
      const itemsWithMeta = admission.items!;

      const nowIso = new Date().toISOString();
      const orderId = 'ord_' + randomUUID();
      const orderNumber = 'ORD-' + randomUUID().substring(0, 6).toUpperCase();

      const rates = (admission.rates ?? studio.settings.printRates) as PricingMatrix | undefined;
      let created;
      try {
        created = await submitCustomerOrder(
          db,
          bodyResult.data.smartPaperLayout ? getEffectiveStorage() : undefined,
          app.log,
          {
            orderId,
            orderNumber,
            studioId: studio.id,
            sessionId: session.sessionId,
            idempotencyKey: bodyResult.data.idempotencyKey,
            customerName: bodyResult.data.customerName,
            customerPhone: bodyResult.data.customerPhone,
            notes: bodyResult.data.notes,
            currency: 'INR',
            status: 'submitted',
            createdAt: nowIso,
            updatedAt: nowIso,
          },
          itemsWithMeta,
          rates,
          bodyResult.data.smartPaperLayout
        );
      } catch (err) {
        if (err instanceof SmartPaperOrderError) {
          return sendError(reply, err.statusCode, err.code, err.message);
        }
        throw err;
      }

      emitOrderCreatedEvent(created);

      return reply.status(201).send(OrderRecordSchema.parse(created));
    }
  );

  // 3. Customer Order Status Retrieval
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
      return reply.status(200).send(OrderRecordSchema.parse(view));
    }
  );
};
