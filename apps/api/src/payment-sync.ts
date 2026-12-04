import type { Db } from 'mongodb';
import type { OrderRecord } from '@snapprint/contracts';
import { deriveOrderPaymentStatus } from '@snapprint/domain';
import { findOrderById, updateOrderPaymentSummary } from './repositories/order.repository.js';
import { listPaymentsByOrder } from './repositories/payment.repository.js';
import { autoDispatchOrderPrintJobs } from './repositories/printer.repository.js';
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
  }

  return { ...summary, order };
}
