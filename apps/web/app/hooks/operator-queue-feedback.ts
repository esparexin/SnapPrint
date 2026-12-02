import { OrderRecord, OrderStatus } from '@snapprint/contracts';
import { OrderApiError } from '../../src/order-client';

export function resolveStatusFeedback(
  updated: OrderRecord,
  newStatus: OrderStatus
): { error?: string; success?: string } {
  const lastReason = updated.events?.length
    ? updated.events[updated.events.length - 1]?.reason
    : undefined;
  if (newStatus === 'processing' && lastReason?.startsWith('Dispatch skipped:')) {
    return { error: `Order #${updated.orderNumber}: ${lastReason}` };
  }
  const msgs: Partial<Record<OrderStatus, string>> = {
    processing:
      updated.paymentStatus === 'PAID'
        ? `Order #${updated.orderNumber} printing started & queued for spooler.`
        : `Order #${updated.orderNumber} moved to Printing (collect payment to auto-dispatch).`,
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
            i.assetId === assetId ? { ...i, isDeleted: true, deletedAt } : i
          ),
        }
  );
}
