import { randomBytes } from 'node:crypto';
import { FastifyBaseLogger } from 'fastify';
import { Db } from 'mongodb';
import {
  ORDER_AUDIT_ACTIONS,
  OrderAuditEvent,
  OrderRecord,
  OrderStatus,
} from '@snapprint/contracts';
import { updateOrderStatus } from './repositories/order.repository.js';
import { autoDispatchOrderPrintJobs } from './repositories/printer.repository.js';
import { notifyStudioPendingJobs } from './studio-job-wakeup.js';

export function buildOrderStatusAuditEvent(params: {
  fromStatus: OrderStatus;
  toStatus: OrderStatus;
  operatorUserId?: string;
  operatorName?: string;
  notes?: string;
  isUnpaidOverride?: boolean;
}): OrderAuditEvent {
  return {
    eventId: `evt_${Date.now()}_${randomBytes(4).toString('hex')}`,
    fromStatus: params.fromStatus,
    toStatus: params.toStatus,
    operatorUserId: params.operatorUserId,
    operatorName: params.operatorName,
    timestamp: new Date().toISOString(),
    reason: params.notes,
    action:
      params.toStatus === 'completed'
        ? ORDER_AUDIT_ACTIONS.HANDOVER_CONFIRMED
        : params.isUnpaidOverride
          ? ORDER_AUDIT_ACTIONS.UNPAID_PRINT_OVERRIDE
          : undefined,
  };
}

export async function dispatchPaidOrderPrintJobsWithDiagnostic(
  db: Db,
  studioId: string,
  orderId: string,
  updatedOrder: OrderRecord,
  log: FastifyBaseLogger,
  options?: { allowUnpaidOverride?: boolean }
): Promise<OrderRecord> {
  const isPaid = (updatedOrder.paymentStatus ?? 'UNPAID') === 'PAID';
  if (!isPaid && !options?.allowUnpaidOverride) {
    return updatedOrder;
  }
  try {
    const dispatched = await autoDispatchOrderPrintJobs(db, studioId, orderId, {
      allowUnpaidOverride: options?.allowUnpaidOverride,
    });
    if (dispatched.length > 0) {
      if (dispatched.some((j) => j.status === 'pending')) notifyStudioPendingJobs(studioId);
      return updatedOrder;
    }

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
