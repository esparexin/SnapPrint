import { FastifyPluginAsync } from 'fastify';
import { Db } from 'mongodb';
import {
  CounterPaymentRequestSchema,
  CounterPaymentResponseSchema,
  PaymentHistoryResponseSchema,
  PaymentSyncResponseSchema,
} from '@snapprint/contracts';
import { deriveOrderPaymentStatus, isSubscriptionActive } from '@snapprint/domain';
import { AppConfig, loadConfig } from './config.js';
import { executeOperatorCounterPayment } from './counter-payment-helper.js';
import { getDb } from './db.js';
import { resolveEffectiveGatewayForStudioId } from './order-status-sync-helper.js';
import type { PaymentGatewayService } from './payment/gateway-service.js';
import { syncPendingGatewayPaymentsForOrder } from './payment-sync.js';
import { requireStudioPermission } from './plugins/authorization.js';
import { findOrderById } from './repositories/order.repository.js';
import { enrichOrderWithAssetRetention } from './repositories/order-retention.repository.js';
import { listPaymentsByOrder } from './repositories/payment.repository.js';
import { getStudioSubscription } from './repositories/subscription.repository.js';

export interface OperatorPaymentRouteOptions {
  db?: Db;
  config?: AppConfig;
  gateway?: PaymentGatewayService;
}

export const operatorPaymentRoutes: FastifyPluginAsync<OperatorPaymentRouteOptions> = async (
  app,
  opts
) => {
  const config = opts?.config ?? loadConfig();
  const getEffectiveDb = (): Db => opts?.db ?? getDb();

  // Record Counter Payment (Cash or Counter UPI)
  app.post<{ Params: { studioId: string; orderId: string } }>(
    '/studios/:studioId/orders/:orderId/payments/counter',
    { preHandler: [requireStudioPermission('record_payments', getEffectiveDb)] },
    async (request, reply) => {
      const db = getEffectiveDb();
      const studioId = request.studioId!;

      const sub = await getStudioSubscription(db, studioId);
      if (!sub || !isSubscriptionActive(sub.expiresAt)) {
        return reply.status(403).send({
          statusCode: 403,
          code: 'SUBSCRIPTION_EXPIRED',
          message: 'Active subscription required to record counter payments.',
        });
      }
      const bodyResult = CounterPaymentRequestSchema.safeParse(request.body);
      if (!bodyResult.success) {
        return reply.status(400).send({
          statusCode: 400,
          code: 'VALIDATION_ERROR',
          message: 'Invalid counter payment payload.',
        });
      }

      const gw = await resolveEffectiveGatewayForStudioId(db, studioId, config, opts?.gateway);
      const result = await executeOperatorCounterPayment(db, {
        studioId,
        orderId: request.params.orderId,
        operatorUserId: request.operator?.user.id,
        payload: bodyResult.data,
        gateway: gw,
      });

      if (!result.ok) {
        return reply.status(result.statusCode).send({
          statusCode: result.statusCode,
          code: result.code,
          message: result.message,
        });
      }

      const enrichedOrder = result.order
        ? await enrichOrderWithAssetRetention(db, studioId, result.order)
        : null;
      return reply.status(200).send(
        CounterPaymentResponseSchema.parse({
          payment: result.payment,
          order: enrichedOrder,
        })
      );
    }
  );

  // List payments for an order (Operator audit trail)
  app.get<{ Params: { studioId: string; orderId: string } }>(
    '/studios/:studioId/orders/:orderId/payments',
    { preHandler: [requireStudioPermission('view_orders', getEffectiveDb)] },
    async (request, reply) => {
      const db = getEffectiveDb();
      const studioId = request.studioId!;
      const order = await findOrderById(db, studioId, request.params.orderId);
      if (!order) {
        return reply.status(404).send({
          statusCode: 404,
          code: 'ORDER_NOT_FOUND',
          message: 'Order was not found.',
        });
      }

      const payments = await listPaymentsByOrder(db, studioId, order.orderId);
      const summary = deriveOrderPaymentStatus(order.totalAmountMinor, payments);

      return reply.status(200).send(
        PaymentHistoryResponseSchema.parse({
          payments,
          totalPaidMinor: summary.paidAmountMinor,
          paymentStatus: summary.paymentStatus,
        })
      );
    }
  );

  // Active Razorpay sync fallback for an unpaid order (Operator)
  app.post<{ Params: { studioId: string; orderId: string } }>(
    '/studios/:studioId/orders/:orderId/payments/sync',
    { preHandler: [requireStudioPermission('record_payments', getEffectiveDb)] },
    async (request, reply) => {
      const db = getEffectiveDb();
      const studioId = request.studioId!;
      const order = await findOrderById(db, studioId, request.params.orderId);
      if (!order) {
        return reply.status(404).send({
          statusCode: 404,
          code: 'ORDER_NOT_FOUND',
          message: 'Order was not found.',
        });
      }

      const gw = await resolveEffectiveGatewayForStudioId(db, studioId, config, opts?.gateway);
      const result = await syncPendingGatewayPaymentsForOrder(
        db,
        studioId,
        order.orderId,
        order.totalAmountMinor,
        gw
      );
      return reply.status(200).send(
        PaymentSyncResponseSchema.parse({
          synced: result.synced,
          order: result.order ?? order,
        })
      );
    }
  );
};
