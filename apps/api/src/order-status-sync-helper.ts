import type { Db } from 'mongodb';
import type { OrderRecord } from '@snapprint/contracts';
import type { AppConfig } from './config.js';
import {
  createPaymentGatewayService,
  resolveEffectiveGateway,
  type PaymentGatewayService,
} from './payment/gateway-service.js';
import { syncPendingGatewayPaymentsForOrder } from './payment-sync.js';
import { summarizePrintJobsForOrder } from './repositories/print-job-queue.repository.js';
import { findStudioDocumentById } from './repositories/studio.repository.js';

export async function resolveEffectiveGatewayForStudioId(
  db: Db,
  studioId: string,
  config: AppConfig,
  override?: PaymentGatewayService
): Promise<PaymentGatewayService> {
  const baseGateway = override ?? createPaymentGatewayService(config);
  const doc = await findStudioDocumentById(db, studioId);
  if (!doc) return baseGateway;
  return resolveEffectiveGateway(
    baseGateway,
    doc.payment?.razorpayKeyId,
    doc.razorpayKeySecret,
    config.razorpayWebhookSecret
  );
}

export async function resolveCustomerOrderStatusView(
  db: Db,
  studioId: string,
  order: OrderRecord,
  config: AppConfig,
  override?: PaymentGatewayService
): Promise<OrderRecord> {
  let effectiveOrder = order;
  const isPaid = effectiveOrder.paymentStatus === 'PAID';
  const isTerminal = effectiveOrder.status === 'cancelled' || effectiveOrder.status === 'completed';

  if (!isPaid && !isTerminal) {
    try {
      const gw = await resolveEffectiveGatewayForStudioId(db, studioId, config, override);
      const syncResult = await syncPendingGatewayPaymentsForOrder(
        db,
        studioId,
        effectiveOrder.orderId,
        effectiveOrder.totalAmountMinor,
        gw
      );
      if (syncResult.order) {
        effectiveOrder = syncResult.order;
      }
    } catch {
      // Non-fatal fallback: return current order state even if gateway lookup fails.
    }
  }

  if (effectiveOrder.paymentStatus === 'PAID') {
    const printJobSummary = await summarizePrintJobsForOrder(db, studioId, effectiveOrder.orderId);
    if (printJobSummary) {
      return { ...effectiveOrder, printJobSummary };
    }
  }

  return effectiveOrder;
}
