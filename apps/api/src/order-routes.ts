import { randomUUID } from 'node:crypto';
import { FastifyPluginAsync, FastifyReply } from 'fastify';
import { Db } from 'mongodb';
import {
  OrderRecordSchema,
  OrderSubmissionRequestSchema,
  QuoteRequestSchema,
  QuoteResponseSchema,
} from '@snapprint/contracts';
import {
  calculateOrderQuote,
  evaluateOrderPrintLimit,
  formatOrderPrintLimitMessage,
  PricingMatrix,
} from '@snapprint/domain';
import { authenticateCustomerSession, verifyStudioSessionOwnership } from './asset-auth.js';
import { AppConfig, loadConfig } from './config.js';
import { getDb } from './db.js';
import { operatorOrderRoutes } from './order-routes-operator.js';
import { resolveCustomerOrderStatusView } from './order-status-sync-helper.js';
import type { PaymentGatewayService } from './payment/gateway-service.js';
import {
  createOrderRecord,
  findOrderBySessionAndId,
  findOrderByStudioAndIdempotency,
} from './repositories/order.repository.js';
import { enrichOrderWithAssetRetention } from './repositories/order-retention.repository.js';
import { checkStudioCheckoutAvailability } from './repositories/subscription.repository.js';
import { prepareOrderAdmission } from './repositories/printer-allowance.repository.js';
import { StorageService } from './storage/storage-service.js';
import { emitOrderCreatedEvent } from './studio-events.js';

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

  // Register operator queue routes
  await app.register(operatorOrderRoutes, { db: opts?.db, storage: opts?.storage });

  // 1. Calculate Authoritative Quote
  app.post<{ Params: { slug: string; sessionId: string } }>(
    '/public/studios/:slug/sessions/:sessionId/quote',
    async (request, reply) => {
      const session = authenticateCustomerSession(request, reply, config.sessionSecret);
      if (!session) return;

      const db = getEffectiveDb();
      const { slug } = request.params;
      const studio = await verifyStudioSessionOwnership(db, slug, session.studioId, reply);
      if (!studio) return;

      const bodyResult = QuoteRequestSchema.safeParse(request.body);
      if (!bodyResult.success) {
        return sendError(reply, 400, 'VALIDATION_ERROR', 'Invalid payload.');
      }

      const { items: rawItems } = bodyResult.data;
      const admission = await prepareOrderAdmission(
        db,
        studio.id,
        session.sessionId,
        rawItems,
        studio.settings.printRates
      );
      if (admission.error) {
        const { status, code, message } = admission.error;
        return sendError(reply, status, code, message);
      }

      try {
        const rates = (admission.rates ?? studio.settings.printRates) as PricingMatrix | undefined;
        const quote = calculateOrderQuote({ items: admission.items!, rates });
        return reply.status(200).send(QuoteResponseSchema.parse(quote));
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to calculate quotation.';
        return sendError(reply, 400, 'PRICING_CALCULATION_ERROR', msg);
      }
    }
  );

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
        studio.settings.printRates
      );
      if (admission.error) {
        const { status, code, message } = admission.error;
        return sendError(reply, status, code, message);
      }
      const itemsWithMeta = admission.items!;

      const quote = calculateOrderQuote({
        items: itemsWithMeta,
        rates: (admission.rates ?? studio.settings.printRates) as PricingMatrix | undefined,
      });
      const limitCheck = evaluateOrderPrintLimit(quote.totalSheets, studio.capabilities);
      if (limitCheck.allowed === false && limitCheck.limit !== undefined) {
        const msg = formatOrderPrintLimitMessage(limitCheck.limit, studio.settings?.contactPhone);
        return sendError(reply, 422, 'PRINTS_LIMIT_EXCEEDED', msg);
      }
      const nowIso = new Date().toISOString();
      const created = await createOrderRecord(db, {
        orderId: 'ord_' + randomUUID(),
        orderNumber: 'ORD-' + randomUUID().substring(0, 6).toUpperCase(),
        studioId: studio.id,
        sessionId: session.sessionId,
        idempotencyKey: bodyResult.data.idempotencyKey,
        customerName: bodyResult.data.customerName,
        customerPhone: bodyResult.data.customerPhone,
        notes: bodyResult.data.notes,
        items: quote.items,
        totalSheets: quote.totalSheets,
        totalAmountMinor: quote.totalAmountMinor,
        currency: 'INR',
        status: 'submitted',
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      const enrichedCreated = await enrichOrderWithAssetRetention(db, studio.id, created);
      emitOrderCreatedEvent(enrichedCreated);

      return reply.status(201).send(OrderRecordSchema.parse(enrichedCreated));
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
      const enrichedView = await enrichOrderWithAssetRetention(db, session.studioId, view);
      return reply.status(200).send(OrderRecordSchema.parse(enrichedView));
    }
  );
};
