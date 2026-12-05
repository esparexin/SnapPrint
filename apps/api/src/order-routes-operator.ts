import { FastifyPluginAsync } from 'fastify';
import { Db } from 'mongodb';
import {
  OrderListResponseSchema,
  OrderRecordSchema,
  OrderStatusUpdateRequestSchema,
} from '@snapprint/contracts';
import {
  canAuthorizePrint,
  canConfirmCustomerHandover,
  canOperatorOverrideUnpaidPrint,
  canTransitionOrderStatus,
} from '@snapprint/domain';
import { getDb } from './db.js';
import { operatorDocumentRoutes } from './order-document-routes.js';
import { operatorRetryRoutes } from './order-retry-routes.js';
import { requireStudioPermission } from './plugins/authorization.js';
import {
  countOrdersByStudio,
  findOrderById,
  listOrdersByStudio,
  OrderQueryFilterStatus,
  updateOrderStatus,
} from './repositories/order.repository.js';
import { findStudioById } from './repositories/studio.repository.js';
import {
  buildOrderStatusAuditEvent,
  dispatchPaidOrderPrintJobsWithDiagnostic,
} from './order-dispatch-helper.js';
import { processOrderCancellationRefund } from './order-refund-helper.js';
import { PaymentGatewayService } from './payment/gateway-service.js';
import { StorageService } from './storage/storage-service.js';
import { emitStudioEvent } from './studio-events.js';

export interface OperatorOrderRouteOptions {
  db?: Db;
  storage?: StorageService;
  gateway?: PaymentGatewayService;
}

export const operatorOrderRoutes: FastifyPluginAsync<OperatorOrderRouteOptions> = async (
  app,
  opts
) => {
  const getEffectiveDb = (): Db => opts?.db ?? getDb();

  // Register document access and deletion sub-routes
  await app.register(operatorDocumentRoutes, opts);
  await app.register(operatorRetryRoutes, opts);

  // Operator Operational Queue: List Orders
  app.get<{
    Params: { studioId: string };
    Querystring: { status?: OrderQueryFilterStatus; limit?: string; skip?: string };
  }>(
    '/studios/:studioId/orders',
    { preHandler: [requireStudioPermission('view_orders', getEffectiveDb)] },
    async (request, reply) => {
      const db = getEffectiveDb();
      const limit = Math.min(Math.max(1, parseInt(request.query.limit || '50', 10) || 50), 100);
      const skip = Math.max(0, parseInt(request.query.skip || '0', 10) || 0);
      const [orders, totalCount] = await Promise.all([
        listOrdersByStudio(db, request.studioId!, { status: request.query.status, limit, skip }),
        countOrdersByStudio(db, request.studioId!, request.query.status),
      ]);
      return reply.send(OrderListResponseSchema.parse({ orders, totalCount, limit, skip }));
    }
  );

  // Operator Operational Queue: Update Order Status with State Machine & Audit Trail
  app.patch<{ Params: { studioId: string; orderId: string } }>(
    '/studios/:studioId/orders/:orderId/status',
    { preHandler: [requireStudioPermission('manage_order_status', getEffectiveDb)] },
    async (request, reply) => {
      const db = getEffectiveDb();
      const bodyResult = OrderStatusUpdateRequestSchema.safeParse(request.body);
      if (!bodyResult.success) {
        return reply.status(400).send({
          statusCode: 400,
          code: 'VALIDATION_ERROR',
          message: 'Invalid status update payload.',
        });
      }

      const existingOrder = await findOrderById(db, request.studioId!, request.params.orderId);
      if (!existingOrder) {
        return reply.status(404).send({
          statusCode: 404,
          code: 'ORDER_NOT_FOUND',
          message: 'Order was not found.',
        });
      }

      const transition = canTransitionOrderStatus(existingOrder.status, bodyResult.data.status);
      if (!transition.allowed) {
        return reply.status(400).send({
          statusCode: 400,
          code: transition.error,
          message: transition.message,
        });
      }

      if (bodyResult.data.status === 'completed') {
        const handoverCheck = canConfirmCustomerHandover(
          existingOrder.status,
          bodyResult.data.confirmedHandover === true
        );
        if (!handoverCheck.allowed) {
          return reply.status(400).send({
            statusCode: 400,
            code: handoverCheck.error,
            message: handoverCheck.message,
          });
        }
      }

      if (bodyResult.data.status === 'processing') {
        const studio = await findStudioById(db, request.studioId!);
        const paymentPolicy = studio?.settings.paymentPolicy ?? 'payment_required';
        const authResult = canAuthorizePrint({
          orderPaymentStatus: existingOrder.paymentStatus ?? 'UNPAID',
          paymentPolicy,
          hasOverridePermission: canOperatorOverrideUnpaidPrint(request.operator?.role),
          confirmUnpaidPrint: bodyResult.data.confirmUnpaidPrint === true,
          requireConfirmForUnpaidOverride: paymentPolicy === 'payment_required',
        });
        if (!authResult.allowed) {
          return reply.status(403).send({
            statusCode: 403,
            code: authResult.reason,
            message: 'Payment is required before printing this order.',
          });
        }
      }

      const event = buildOrderStatusAuditEvent({
        fromStatus: existingOrder.status,
        toStatus: bodyResult.data.status,
        operatorUserId: request.operator?.user.id,
        operatorName: request.operator?.user.name,
        notes: bodyResult.data.notes,
        isUnpaidOverride:
          bodyResult.data.status === 'processing' &&
          bodyResult.data.confirmUnpaidPrint === true &&
          (existingOrder.paymentStatus ?? 'UNPAID') !== 'PAID',
      });

      if (bodyResult.data.status === 'cancelled') {
        const refundRes = await processOrderCancellationRefund(
          db,
          request.studioId!,
          request.params.orderId,
          bodyResult.data.notes,
          opts?.gateway
        );
        if (refundRes.refunded) {
          event.action = 'payment_refunded';
          event.reason = bodyResult.data.notes
            ? `${bodyResult.data.notes} | ${refundRes.reason}`
            : refundRes.reason;
        }
      }

      const updated = await updateOrderStatus(
        db,
        request.studioId!,
        request.params.orderId,
        bodyResult.data.status,
        event
      );
      if (!updated) {
        return reply
          .status(404)
          .send({ statusCode: 404, code: 'ORDER_NOT_FOUND', message: 'Order was not found.' });
      }

      const finalOrder =
        bodyResult.data.status === 'processing'
          ? await dispatchPaidOrderPrintJobsWithDiagnostic(
              db,
              request.studioId!,
              request.params.orderId,
              updated,
              request.log,
              { allowUnpaidOverride: bodyResult.data.confirmUnpaidPrint === true }
            )
          : updated;
      emitStudioEvent({
        type: 'order.status_changed',
        studioId: request.studioId!,
        orderId: finalOrder.orderId,
        orderNumber: finalOrder.orderNumber,
        paymentStatus: finalOrder.paymentStatus,
        orderStatus: finalOrder.status,
      });
      return reply.status(200).send(OrderRecordSchema.parse(finalOrder));
    }
  );
};
