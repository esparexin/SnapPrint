import { OrderListResponse, OrderRecord, OrderStatus } from '@snapprint/contracts';
import {
  deleteOperatorOrderDocument,
  retryOperatorOrderPrint,
  updateOperatorOrderStatus,
} from '../../src/order-client';
import { invalidateOperatorMutation } from '../../src/operator-requests';
import { browserRequests, RequestKey } from '../../src/request-store';
import {
  applyDeletedAssetToOrders,
  resolveRetryFeedback,
  resolveStatusFeedback,
  resolveStatusUpdateError,
} from './operator-queue-feedback';

export interface QueueMutationContext {
  studioId: string;
  key: RequestKey;
  setFeedback: (f: { error?: string | null; success?: string | null }) => void;
  setUpdatingId: (id: string | null) => void;
}

async function runMutation(
  ctx: QueueMutationContext,
  orderId: string | null,
  task: () => Promise<void>,
  mapError: (err: unknown) => string
): Promise<boolean> {
  if (orderId) ctx.setUpdatingId(orderId);
  ctx.setFeedback({});
  try {
    await task();
    return true;
  } catch (err) {
    ctx.setFeedback({ error: mapError(err) });
    return false;
  } finally {
    if (orderId) ctx.setUpdatingId(null);
  }
}

export function performQueueStatusChange(
  ctx: QueueMutationContext,
  orderId: string,
  newStatus: OrderStatus,
  confirmedHandover?: boolean
): Promise<boolean> {
  return runMutation(
    ctx,
    orderId,
    async () => {
      const updated = await updateOperatorOrderStatus(
        ctx.studioId,
        orderId,
        newStatus,
        undefined,
        confirmedHandover
      );
      invalidateOperatorMutation(ctx.key, 'orders', 'jobs', 'metrics');
      ctx.setFeedback(resolveStatusFeedback(updated, newStatus));
    },
    resolveStatusUpdateError
  );
}

export function performQueueDocumentDelete(
  ctx: QueueMutationContext,
  orderId: string,
  assetId: string
): Promise<boolean> {
  return runMutation(
    ctx,
    null,
    async () => {
      await deleteOperatorOrderDocument(ctx.studioId, orderId, assetId);
      invalidateOperatorMutation(ctx.key, 'orders');
      browserRequests.update<OrderListResponse>(ctx.key, (prev) => ({
        ...prev,
        orders: applyDeletedAssetToOrders(prev.orders, orderId, assetId),
      }));
      browserRequests.invalidate([...ctx.key.slice(0, 4), 'preview', orderId, assetId], true);
      ctx.setFeedback({ success: 'Document deleted successfully.' });
    },
    (err) => (err instanceof Error ? err.message : 'Failed to delete document')
  );
}

export function performQueueRetryPrint(
  ctx: QueueMutationContext,
  order: OrderRecord
): Promise<boolean> {
  return runMutation(
    ctx,
    order.orderId,
    async () => {
      const res = await retryOperatorOrderPrint(ctx.studioId, order.orderId);
      invalidateOperatorMutation(ctx.key, 'orders', 'jobs', 'metrics');
      ctx.setFeedback(resolveRetryFeedback(order, res.resetCount));
    },
    (err) => (err instanceof Error ? err.message : 'Failed to retry print jobs')
  );
}
