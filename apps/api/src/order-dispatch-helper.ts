import { randomBytes } from 'node:crypto';
import { FastifyBaseLogger } from 'fastify';
import { Db } from 'mongodb';
import {
  ORDER_AUDIT_ACTIONS,
  OrderAuditEvent,
  OrderListQuery,
  OrderListResponseSchema,
  OrderRecord,
  OrderStatus,
} from '@snapprint/contracts';
import { resolvePrinterForJob } from '@snapprint/domain';
import {
  countOrdersByStudio,
  listOrdersByStudio,
  updateOrderStatus,
} from './repositories/order.repository.js';
import {
  enrichOrderWithAssetRetention,
  enrichOrdersWithAssetRetention,
} from './repositories/order-retention.repository.js';
import {
  autoDispatchOrderPrintJobs,
  listStudioPrintersWithLiveness,
} from './repositories/printer.repository.js';
import { notifyStudioPendingJobs } from './studio-job-wakeup.js';

export async function buildEnrichedOrderListResponse(
  db: Db,
  studioId: string,
  orders: readonly OrderRecord[],
  totalCount: number,
  limit: number,
  skip: number
) {
  const now = new Date();
  const enriched = await enrichOrdersWithAssetRetention(db, studioId, orders, now);
  return OrderListResponseSchema.parse({
    orders: enriched,
    totalCount,
    limit,
    skip,
    serverTime: now.toISOString(),
  });
}

export async function listEnrichedOrdersPage(db: Db, studioId: string, query: OrderListQuery) {
  const limit = Math.min(Math.max(1, query.limit ?? 50), 100);
  const skip = Math.max(0, query.skip ?? 0);
  const [orders, totalCount] = await Promise.all([
    listOrdersByStudio(db, studioId, {
      status: query.status,
      search: query.search,
      limit,
      skip,
    }),
    countOrdersByStudio(db, studioId, query.status, query.search),
  ]);
  return buildEnrichedOrderListResponse(db, studioId, orders, totalCount, limit, skip);
}

export { enrichOrderWithAssetRetention };

export function buildOrderStatusAuditEvent(params: {
  fromStatus: OrderStatus;
  toStatus: OrderStatus;
  operatorUserId?: string;
  operatorName?: string;
  notes?: string;
}): OrderAuditEvent {
  return {
    eventId: `evt_${Date.now()}_${randomBytes(4).toString('hex')}`,
    fromStatus: params.fromStatus,
    toStatus: params.toStatus,
    operatorUserId: params.operatorUserId,
    operatorName: params.operatorName,
    timestamp: new Date().toISOString(),
    reason: params.notes,
    action: params.toStatus === 'completed' ? ORDER_AUDIT_ACTIONS.HANDOVER_CONFIRMED : undefined,
  };
}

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
    if (dispatched.some((j) => j.status === 'pending')) notifyStudioPendingJobs(studioId);
    const expectedCount = updatedOrder.items?.length ?? 0;
    if (dispatched.length >= expectedCount) {
      return updatedOrder;
    }

    const printers = (await listStudioPrintersWithLiveness(db, studioId)).filter(
      (p) => p.isEnabled !== false
    );
    const dispatchedIds = new Set(dispatched.map((j) => j.itemId));
    const missingItem =
      updatedOrder.items?.find((it, idx) => !dispatchedIds.has(it.itemId ?? `item_${idx + 1}`)) ??
      updatedOrder.items?.[0];
    const routeCheck = missingItem
      ? resolvePrinterForJob({
          colorMode: missingItem.colorMode === 'color' ? 'color' : 'bw',
          paperSize: missingItem.paperSize,
          sides: missingItem.sides,
          scaling: missingItem.scaling,
          orientation: missingItem.orientation,
          printers,
        })
      : undefined;
    const skipCode = routeCheck?.reason ?? 'NO_MATCHING_PRINTER';

    log.warn(
      { studioId, orderId, skipCode, dispatchedCount: dispatched.length, expectedCount },
      'Auto-dispatch skipped one or more items during operator start-print transition'
    );
    const reason =
      dispatched.length === 0
        ? `Dispatch skipped: ${skipCode} — no matching online printer for job specs (check PC agent or Retry Print).`
        : `Dispatch partial (${dispatched.length}/${expectedCount} queued): skipped ${missingItem?.filename ?? 'item'} (${skipCode}).`;
    const diagEvent: OrderAuditEvent = {
      eventId: `evt_nodisp_${Date.now()}`,
      fromStatus: 'processing',
      toStatus: 'processing',
      timestamp: new Date().toISOString(),
      reason,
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
