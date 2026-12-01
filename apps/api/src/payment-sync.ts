import type { Db } from 'mongodb';
import { deriveOrderPaymentStatus } from '@snapprint/domain';
import { listPaymentsByOrder } from './repositories/payment.repository.js';
import { updateOrderPaymentSummary } from './repositories/order.repository.js';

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
