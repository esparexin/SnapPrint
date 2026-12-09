import { FastifyPluginAsync, FastifyReply } from 'fastify';
import { Db } from 'mongodb';
import {
  PaymentInitiateRequestSchema,
  PaymentInitiateResponseSchema,
  PaymentVerifyRequestSchema,
  PaymentRecordSchema,
  PaymentHistoryResponseSchema,
} from '@snapprint/contracts';
import { deriveOrderPaymentStatus, validatePaymentAttempt } from '@snapprint/domain';
import { AppConfig, loadConfig } from './config.js';
import { getDb } from './db.js';
import { createPaymentGatewayService, PaymentGatewayService } from './payment/gateway-service.js';
import { createPaymentRecord, listPaymentsByOrder } from './repositories/payment.repository.js';
import { findOrderBySessionAndId } from './repositories/order.repository.js';
import { verifyAndReconcilePayment } from './payment-verification-guards.js';
import {
  ensureOnlinePaymentEnabled,
  resolvePaymentCustomerContext,
} from './payment-studio-gateway.js';
import { checkStudioCheckoutAvailability } from './repositories/subscription.repository.js';

export interface PaymentRouteOptions {
  config?: AppConfig;
  db?: Db;
  gateway?: PaymentGatewayService;
}

const sendErr = (reply: FastifyReply, code: number, errCode: string, msg: string) =>
  reply.status(code).send({ statusCode: code, code: errCode, message: msg });

export const paymentRoutes: FastifyPluginAsync<PaymentRouteOptions> = async (app, opts) => {
  const config = opts?.config ?? loadConfig();
  const getEffectiveDb = (): Db => opts?.db ?? getDb();
  const gateway = opts?.gateway ?? createPaymentGatewayService(config);

  // Customer: Initiate Online Payment
  app.post<{ Params: { slug: string; orderId: string } }>(
    '/public/studios/:slug/orders/:orderId/pay/initiate',
    async (request, reply) => {
      const db = getEffectiveDb();
      const ctx = await resolvePaymentCustomerContext(
        db,
        request,
        reply,
        gateway,
        config,
        opts?.gateway
      );
      if (!ctx) return;
      const { studio, gw, sessionId } = ctx;

      const avail = await checkStudioCheckoutAvailability(db, studio);
      if (!avail.allowed) {
        return sendErr(
          reply,
          403,
          avail.reason,
          `Studio checkout is currently unavailable: ${avail.reason}`
        );
      }

      if (!ensureOnlinePaymentEnabled(ctx.doc, reply)) return;

      const bodyResult = PaymentInitiateRequestSchema.safeParse(request.body);
      if (!bodyResult.success || bodyResult.data.orderId !== request.params.orderId) {
        return sendErr(reply, 400, 'VALIDATION_ERROR', 'Invalid payload.');
      }

      const order = await findOrderBySessionAndId(db, studio.id, sessionId, request.params.orderId);
      if (!order) return sendErr(reply, 404, 'ORDER_NOT_FOUND', 'Order not found.');

      const paidMinor = order.paidAmountMinor ?? 0;
      const validation = validatePaymentAttempt(
        {
          totalAmountMinor: order.totalAmountMinor,
          paidAmountMinor: paidMinor,
          paymentStatus: order.paymentStatus ?? 'UNPAID',
          status: order.status,
        },
        order.totalAmountMinor - paidMinor
      );
      if (!validation.valid) {
        return sendErr(
          reply,
          400,
          validation.error ?? 'PAYMENT_REJECTED',
          `Payment attempt rejected: ${validation.error}`
        );
      }

      const paymentId = `pay_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const gatewayOrder = await gw.createGatewayOrder({
        orderId: order.orderId,
        amountMinor: validation.remainingMinor,
        currency: 'INR',
        receipt: paymentId,
        notes: { studioId: studio.id, orderId: order.orderId, paymentId },
      });

      const now = new Date().toISOString();
      await createPaymentRecord(db, {
        paymentId,
        orderId: order.orderId,
        studioId: studio.id,
        sessionId: order.sessionId,
        method: 'razorpay',
        amountMinor: validation.remainingMinor,
        currency: 'INR',
        status: 'CREATED',
        gatewayOrderId: gatewayOrder.gatewayOrderId,
        createdAt: now,
        updatedAt: now,
      });

      return reply.status(200).send(
        PaymentInitiateResponseSchema.parse({
          paymentId,
          orderId: order.orderId,
          amountMinor: validation.remainingMinor,
          currency: 'INR',
          gatewayOrderId: gatewayOrder.gatewayOrderId,
          keyId: gw.getKeyId(),
          customerName: order.customerName,
          customerPhone: order.customerPhone,
        })
      );
    }
  );

  // Customer: Verify Online Payment
  app.post<{ Params: { slug: string; orderId: string } }>(
    '/public/studios/:slug/orders/:orderId/pay/verify',
    async (request, reply) => {
      const db = getEffectiveDb();
      const ctx = await resolvePaymentCustomerContext(
        db,
        request,
        reply,
        gateway,
        config,
        opts?.gateway
      );
      if (!ctx) return;

      const bodyResult = PaymentVerifyRequestSchema.safeParse(request.body);
      if (!bodyResult.success) return sendErr(reply, 400, 'VALIDATION_ERROR', 'Invalid payload.');

      const result = await verifyAndReconcilePayment(
        db,
        ctx.studio.id,
        request.params.orderId,
        ctx.sessionId,
        bodyResult.data,
        ctx.gw
      );
      if (!result.ok) {
        return sendErr(reply, result.error.status, result.error.code, result.error.message);
      }
      return reply.status(200).send(PaymentRecordSchema.parse(result.payment));
    }
  );

  // Customer: Payment History / Status
  app.get<{ Params: { slug: string; orderId: string } }>(
    '/public/studios/:slug/orders/:orderId/payments',
    async (request, reply) => {
      const db = getEffectiveDb();
      const ctx = await resolvePaymentCustomerContext(
        db,
        request,
        reply,
        gateway,
        config,
        opts?.gateway
      );
      if (!ctx) return;
      const { doc, sessionId } = ctx;

      const order = await findOrderBySessionAndId(db, doc.id, sessionId, request.params.orderId);
      if (!order) return sendErr(reply, 404, 'ORDER_NOT_FOUND', 'Order was not found.');

      const payments = await listPaymentsByOrder(db, doc.id, order.orderId);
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
};
