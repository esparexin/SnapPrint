import type { Db } from 'mongodb';
import type { OrderRecord } from '@snapprint/contracts';
import { deriveOrderPaymentStatus } from '@snapprint/domain';
import { findOrderById, updateOrderPaymentSummary } from './repositories/order.repository.js';
import { listPaymentsByOrder, updatePaymentStatus } from './repositories/payment.repository.js';
import type { PaymentGatewayService } from './payment/gateway-service.js';
import { autoDispatchOrderPrintJobs } from './repositories/printer.repository.js';
import { emitStudioEvent } from './studio-events.js';
import { notifyStudioPendingJobs } from './studio-job-wakeup.js';

export async function syncPayment(
  db: Db,
  studioId: string,
  orderId: string,
  totalAmountMinor: number
) {
  const allPayments = await listPaymentsByOrder(db, studioId, orderId);
  const summary = deriveOrderPaymentStatus(totalAmountMinor, allPayments);
  await updateOrderPaymentSummary(
    db,
    studioId,
    orderId,
    summary.paidAmountMinor,
    summary.paymentStatus
  );
  return summary;
}

export async function reconcileOrderPaymentAndDispatch(
  db: Db,
  studioId: string,
  orderId: string,
  totalAmountMinor: number,
  options: { dispatchIfPaid?: boolean } = {}
): Promise<ReturnType<typeof deriveOrderPaymentStatus> & { order: OrderRecord | null }> {
  const allPayments = await listPaymentsByOrder(db, studioId, orderId);
  const summary = deriveOrderPaymentStatus(totalAmountMinor, allPayments);
  let order = await updateOrderPaymentSummary(
    db,
    studioId,
    orderId,
    summary.paidAmountMinor,
    summary.paymentStatus
  );

  if (options.dispatchIfPaid !== false && summary.paymentStatus === 'PAID') {
    const dispatched = await autoDispatchOrderPrintJobs(db, studioId, orderId);
    if (dispatched.some((j) => j.status === 'pending')) notifyStudioPendingJobs(studioId);
    order = (await findOrderById(db, studioId, orderId)) ?? order;
    emitStudioEvent({
      type: 'order.payment_paid',
      studioId,
      orderId,
      orderNumber: order?.orderNumber,
      paymentStatus: summary.paymentStatus,
      orderStatus: order?.status,
    });
    if (dispatched.length > 0) {
      emitStudioEvent({
        type: 'print_job.updated',
        studioId,
        orderId,
        orderNumber: order?.orderNumber,
        jobStatus: 'pending',
      });
    }
  }

  return { ...summary, order };
}

export async function syncPendingGatewayPaymentsForOrder(
  db: Db,
  studioId: string,
  orderId: string,
  totalAmountMinor: number,
  gateway: PaymentGatewayService
): Promise<{ synced: boolean; order: OrderRecord | null }> {
  if (!gateway.fetchGatewayOrderPayments) {
    return { synced: false, order: null };
  }
  const payments = await listPaymentsByOrder(db, studioId, orderId);
  const pendingRazorpay = payments.filter(
    (p) =>
      p.method === 'razorpay' &&
      (p.status === 'CREATED' || p.status === 'PENDING') &&
      typeof p.gatewayOrderId === 'string' &&
      p.gatewayOrderId.length > 0
  );
  if (pendingRazorpay.length === 0) {
    return { synced: false, order: null };
  }

  let anyUpdated = false;
  for (const payment of pendingRazorpay) {
    const gatewayOrderId = payment.gatewayOrderId!;
    const remote = await gateway.fetchGatewayOrderPayments(gatewayOrderId);
    if (!remote.captured || !remote.gatewayPaymentId) continue;

    const updated = await updatePaymentStatus(db, studioId, payment.paymentId, 'SUCCEEDED', {
      gatewayPaymentId: remote.gatewayPaymentId,
      gatewayCapturedAt: remote.capturedAt ?? new Date(),
    });
    if (updated) anyUpdated = true;
  }

  if (!anyUpdated) {
    return { synced: false, order: null };
  }

  const reconciled = await reconcileOrderPaymentAndDispatch(
    db,
    studioId,
    orderId,
    totalAmountMinor,
    {
      dispatchIfPaid: true,
    }
  );
  return { synced: true, order: reconciled.order };
}
