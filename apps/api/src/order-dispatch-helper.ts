import { FastifyBaseLogger } from 'fastify';
import { Db } from 'mongodb';
import { OrderAuditEvent, OrderRecord } from '@snapprint/contracts';
import { updateOrderStatus } from './repositories/order.repository.js';
import { autoDispatchOrderPrintJobs } from './repositories/printer.repository.js';

export async function dispatchPaidOrderPrintJobsWithDiagnostic(
  db: Db,
  studioId: string,
  orderId: string,
  updatedOrder: OrderRecord,
  log: FastifyBaseLogger
): Promise<OrderRecord> {
  if ((updatedOrder.paymentStatus ?? 'UNPAID') !== 'PAID') {
    return updatedOrder;
  }
  try {
    const dispatched = await autoDispatchOrderPrintJobs(db, studioId, orderId);
    if (dispatched.length > 0) return updatedOrder;

    log.warn(
      { studioId, orderId },
      'Auto-dispatch returned 0 print jobs during operator start-print transition'
    );
    const diagEvent: OrderAuditEvent = {
      eventId: `evt_nodisp_${Date.now()}`,
      fromStatus: 'processing',
      toStatus: 'processing',
      timestamp: new Date().toISOString(),
      reason:
        'Dispatch skipped: no matching online printer for job specs (check PC agent or Retry Print).',
    };
    return (
      (await updateOrderStatus(db, studioId, orderId, 'processing', diagEvent)) ?? updatedOrder
    );
  } catch (dispatchErr) {
    log.error(
      { err: dispatchErr, studioId, orderId },
      'Failed to auto-dispatch print jobs during operator start-print transition'
    );
    return updatedOrder;
  }
}
