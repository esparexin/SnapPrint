import { useCallback, useState } from 'react';
import { OrderListResponse, OrderRecord, OrderStatus } from '@snapprint/contracts';
import {
  deleteOperatorOrderDocument,
  fetchOperatorOrderQueue,
  retryOperatorOrderPrint,
  updateOperatorOrderStatus,
} from '../../src/order-client';
import type { OrderQueueFilterTab } from '../components/order-queue-filter-bar';
import {
  applyDeletedAssetToOrders,
  resolvePaymentSuccessMessage,
  resolveQueueError,
  resolveRetryFeedback,
  resolveStatusFeedback,
  resolveStatusUpdateError,
} from './operator-queue-feedback';
import { browserRequests } from '../../src/request-store';
import {
  invalidateOperatorMutation,
  operatorRequestKey,
  ORDER_POLL_MS,
  STUDIO_RECONCILE_MS,
} from '../../src/operator-requests';
import { useServerRequest } from './use-server-request';
import { useAutoDismiss } from './use-auto-dismiss';

export const ORDERS_PAGE_SIZE = 20;

export function useOperatorQueue(
  studioId: string,
  statusFilter: OrderQueueFilterTab,
  page: number,
  active: boolean,
  live: boolean
) {
  const skip = Math.max(0, page - 1) * ORDERS_PAGE_SIZE;
  const key = operatorRequestKey(studioId, 'orders', statusFilter, ORDERS_PAGE_SIZE, skip);
  const queue = useServerRequest(
    active ? key : null,
    (signal) =>
      fetchOperatorOrderQueue(
        studioId,
        statusFilter === 'all' ? undefined : statusFilter,
        { limit: ORDERS_PAGE_SIZE, skip },
        signal
      ),
    { staleMs: ORDER_POLL_MS, pollMs: live ? STUDIO_RECONCILE_MS : ORDER_POLL_MS }
  );
  const data = queue.data ?? browserRequests.snapshot<OrderListResponse>(key).data;
  const [feedback, setFeedback] = useState<{ error?: string | null; success?: string | null }>({});
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  useAutoDismiss(feedback.success ?? null, () => setFeedback((f) => ({ ...f, success: null })));
  const clearFeedback = useCallback(() => setFeedback({}), []);

  async function handleStatusChange(
    orderId: string,
    newStatus: OrderStatus,
    confirmedHandover?: boolean
  ): Promise<boolean> {
    setUpdatingId(orderId);
    clearFeedback();
    try {
      const updated = await updateOperatorOrderStatus(
        studioId,
        orderId,
        newStatus,
        undefined,
        confirmedHandover
      );
      invalidateOperatorMutation(key, 'orders', 'jobs', 'metrics');
      setFeedback(resolveStatusFeedback(updated, newStatus));
      return true;
    } catch (err) {
      setFeedback({ error: resolveStatusUpdateError(err) });
      return false;
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleDeleteDocument(orderId: string, assetId: string) {
    clearFeedback();
    try {
      await deleteOperatorOrderDocument(studioId, orderId, assetId);
      invalidateOperatorMutation(key, 'orders');
      browserRequests.update<OrderListResponse>(key, (prev) => ({
        ...prev,
        orders: applyDeletedAssetToOrders(prev.orders, orderId, assetId),
      }));
      browserRequests.invalidate([...key.slice(0, 4), 'preview', orderId, assetId], true);
      setFeedback({ success: 'Document deleted successfully.' });
      return true;
    } catch (err) {
      setFeedback({ error: err instanceof Error ? err.message : 'Failed to delete document' });
      return false;
    }
  }

  function handlePaymentSuccess(updatedOrder: OrderRecord) {
    invalidateOperatorMutation(key, 'orders', 'jobs', 'metrics');
    browserRequests.update<OrderListResponse>(key, (prev) => ({
      ...prev,
      orders: prev.orders.map((o) => (o.orderId === updatedOrder.orderId ? updatedOrder : o)),
    }));
    setFeedback({ success: resolvePaymentSuccessMessage(updatedOrder) });
  }

  async function handleRetryPrint(order: OrderRecord) {
    setUpdatingId(order.orderId);
    clearFeedback();
    try {
      const res = await retryOperatorOrderPrint(studioId, order.orderId);
      invalidateOperatorMutation(key, 'orders', 'jobs', 'metrics');
      setFeedback(resolveRetryFeedback(order, res.resetCount));
    } catch (err) {
      setFeedback({ error: err instanceof Error ? err.message : 'Failed to retry print jobs' });
    } finally {
      setUpdatingId(null);
    }
  }

  return {
    orders: data?.orders ?? [],
    totalCount: data?.totalCount ?? 0,
    serverTime: data?.serverTime,
    loading: queue.loading,
    error: resolveQueueError(feedback.error, queue.error, Boolean(data)),
    successMessage: feedback.success ?? null,
    updatingId,
    loadOrders: () => {
      clearFeedback();
      void queue
        .refresh()
        .catch((err: unknown) => setFeedback({ error: resolveQueueError(null, err, false) }));
    },
    reconcileOrder: async (orderId: string): Promise<OrderRecord | null> => {
      invalidateOperatorMutation(key, 'orders', 'jobs', 'metrics');
      const refreshed = await queue.refresh().catch(() => undefined);
      return refreshed?.orders.find((o) => o.orderId === orderId) ?? null;
    },
    handleStatusChange,
    handleDeleteDocument,
    handlePaymentSuccess,
    handleRetryPrint,
    clearFeedback,
  };
}
