import { OrderRecord, OrderStatus } from '@snapprint/contracts';
import { OrderApiError } from '../../src/order-client';

export function resolveStatusFeedback(
  updated: OrderRecord,
  newStatus: OrderStatus
): { error?: string; success?: string } {
  const lastEvent = updated.events?.length ? updated.events[updated.events.length - 1] : undefined;
  const lastReason = lastEvent?.reason;
  if (newStatus === 'processing' && lastReason?.startsWith('Dispatch skipped:')) {
    return { error: `Order #${updated.orderNumber}: ${lastReason}` };
  }
  const msgs: Partial<Record<OrderStatus, string>> = {
    processing:
      updated.paymentStatus === 'PAID'
        ? `Order #${updated.orderNumber} printing started & queued for spooler.`
        : `Order #${updated.orderNumber} moved to Printing (collect payment before printing).`,
    ready: `Order #${updated.orderNumber} marked ready for pickup.`,
    completed: `Order #${updated.orderNumber} handover completed.`,
    cancelled: `Order #${updated.orderNumber} cancelled.`,
  };
  return { success: msgs[newStatus] };
}

export function resolveStatusUpdateError(err: unknown): string {
  const isPayReq =
    (err instanceof OrderApiError && err.code === 'PAYMENT_REQUIRED_BEFORE_PRINT') ||
    (err instanceof Error && err.message.includes('PAYMENT_REQUIRED_BEFORE_PRINT'));
  if (isPayReq) return 'Payment Required: Collect payment before printing this order.';
  return err instanceof Error ? err.message : 'Failed to update status';
}

export function applyDeletedAssetToOrders(
  orders: OrderRecord[],
  orderId: string,
  assetId: string
): OrderRecord[] {
  const deletedAt = new Date().toISOString();
  return orders.map((o) =>
    o.orderId !== orderId
      ? o
      : {
          ...o,
          items: o.items.map((i) =>
            i.assetId === assetId
              ? {
                  ...i,
                  isDeleted: true,
                  deletedAt,
                  deletionStatus: 'deleted' as const,
                  deletionReason: 'manual_operator_delete' as const,
                }
              : i
          ),
        }
  );
}

export function resolvePaymentSuccessMessage(order: OrderRecord): string {
  return order.status === 'processing'
    ? `Payment recorded & order #${order.orderNumber} dispatched to printer.`
    : `Payment recorded for order #${order.orderNumber}.`;
}

export function resolveRetryFeedback(
  order: OrderRecord,
  count: number
): { error?: string; success?: string } {
  return count === 0
    ? { error: `Order #${order.orderNumber}: 0 print jobs queued. Check printer status & specs.` }
    : { success: `Order #${order.orderNumber}: ${count} print job(s) queued.` };
}

export function resolveQueueError(
  feedbackError: string | null | undefined,
  queueError: unknown,
  hasData: boolean
): string | null {
  if (feedbackError) return feedbackError;
  if (!queueError || hasData) return null;
  return queueError instanceof Error ? queueError.message : 'Failed to load order queue';
}
