import type { Db } from 'mongodb';
import { ORDER_AUDIT_ACTIONS, type OrderRecord } from '@snapprint/contracts';
import { deriveOrderPaymentStatus } from '@snapprint/domain';
import {
  findOrderById,
  type OrderDocument,
  ORDERS_COLLECTION,
  updateOrderPaymentSummary,
} from './repositories/order.repository.js';
import { listPaymentsByOrder, updatePaymentStatus } from './repositories/payment.repository.js';
import type { PaymentGatewayService } from './payment/gateway-service.js';
import {
  autoDispatchOrderPrintJobs,
  findPrintJobsByOrderId,
} from './repositories/printer.repository.js';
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

async function canAutoDispatchOnPayment(
  db: Db,
  studioId: string,
  orderId: string
): Promise<boolean> {
  const orderDoc = await db
    .collection<OrderDocument>(ORDERS_COLLECTION)
    .findOne(
      { studioId, orderId },
      { projection: { _id: 0, status: 1, jobsDispatchedAt: 1, 'events.action': 1 } }
    );
  if (!orderDoc) return false;
  if (
    orderDoc.status === 'ready' ||
    orderDoc.status === 'completed' ||
    orderDoc.status === 'cancelled'
  ) {
    return false;
  }
  if (orderDoc.status === 'processing') {
    if (orderDoc.jobsDispatchedAt) return false;
    const events = (orderDoc.events as Array<{ action?: string }> | undefined) ?? [];
    if (events.some((e) => e.action === ORDER_AUDIT_ACTIONS.UNPAID_PRINT_OVERRIDE)) return false;
    const existingJobs = await findPrintJobsByOrderId(db, orderId, studioId);
    if (existingJobs.length > 0) return false;
  }
  return true;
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
    const shouldDispatch = await canAutoDispatchOnPayment(db, studioId, orderId);
    const dispatched = shouldDispatch
      ? await autoDispatchOrderPrintJobs(db, studioId, orderId)
      : [];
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

export async function reconcilePendingOnlineBeforeCounterPayment(
  db: Db,
  studioId: string,
  order: OrderRecord,
  gateway: PaymentGatewayService
): Promise<{ alreadyPaid: boolean; order: OrderRecord }> {
  const payments = await listPaymentsByOrder(db, studioId, order.orderId);
  const derived = deriveOrderPaymentStatus(order.totalAmountMinor, payments);
  if (derived.paymentStatus === 'PAID') {
    const reconciled = await reconcileOrderPaymentAndDispatch(
      db,
      studioId,
      order.orderId,
      order.totalAmountMinor,
      { dispatchIfPaid: true }
    );
    return { alreadyPaid: true, order: reconciled.order ?? order };
  }

  const hasPendingOnline = payments.some(
    (p) =>
      p.method === 'razorpay' &&
      (p.status === 'CREATED' || p.status === 'PENDING' || p.status === 'PROCESSING') &&
      Boolean(p.gatewayOrderId)
  );
  if (hasPendingOnline) {
    try {
      const syncResult = await syncPendingGatewayPaymentsForOrder(
        db,
        studioId,
        order.orderId,
        order.totalAmountMinor,
        gateway
      );
      if (syncResult.synced && syncResult.order) {
        return {
          alreadyPaid: syncResult.order.paymentStatus === 'PAID',
          order: syncResult.order,
        };
      }
    } catch {
      // Gateway lookup errors must not permanently block counter collection when uncaptured.
    }
  }
  return { alreadyPaid: false, order };
}

export async function cancelUncapturedOnlinePaymentsForOrder(
  db: Db,
  studioId: string,
  orderId: string
): Promise<void> {
  const payments = await listPaymentsByOrder(db, studioId, orderId);
  for (const p of payments) {
    if (
      p.method === 'razorpay' &&
      (p.status === 'CREATED' || p.status === 'PENDING' || p.status === 'PROCESSING')
    ) {
      await updatePaymentStatus(db, studioId, p.paymentId, 'CANCELLED');
    }
  }
}
