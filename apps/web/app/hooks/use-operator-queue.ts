import { useCallback, useEffect, useState } from 'react';
import { OrderRecord, OrderStatus } from '@snapprint/contracts';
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
  resolveRetryFeedback,
  resolveStatusFeedback,
  resolveStatusUpdateError,
} from './operator-queue-feedback';
import { useAutoDismiss } from './use-auto-dismiss';

export const ORDERS_PAGE_SIZE = 20;

export function useOperatorQueue(studioId: string, statusFilter: OrderQueueFilterTab, page = 1) {
  const [queueState, setQueueState] = useState<{
    orders: OrderRecord[];
    totalCount: number;
    serverTime?: string;
  }>({ orders: [], totalCount: 0 });
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ error?: string | null; success?: string | null }>({});
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  useAutoDismiss(feedback.success ?? null, () => setFeedback((f) => ({ ...f, success: null })));
  const clearFeedback = useCallback(() => setFeedback({}), []);

  const loadOrders = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
        clearFeedback();
      }
      try {
        const skip = Math.max(0, page - 1) * ORDERS_PAGE_SIZE;
        const filter = statusFilter === 'all' ? undefined : statusFilter;
        const res = await fetchOperatorOrderQueue(studioId, filter, {
          limit: ORDERS_PAGE_SIZE,
          skip,
        });
        setQueueState((prev) => ({
          orders: res.orders,
          totalCount: res.totalCount,
          serverTime: res.serverTime ?? prev.serverTime,
        }));
      } catch (err) {
        if (!silent)
          setFeedback({ error: err instanceof Error ? err.message : 'Failed to load order queue' });
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [studioId, statusFilter, page, clearFeedback]
  );

  useEffect(() => {
    void loadOrders(false);
    const interval = setInterval(
      () =>
        (typeof document === 'undefined' || document.visibilityState === 'visible') &&
        void loadOrders(true),
      15000
    );
    return () => clearInterval(interval);
  }, [loadOrders]);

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
      void loadOrders(true);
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
      setQueueState((prev) => ({
        ...prev,
        orders: applyDeletedAssetToOrders(prev.orders, orderId, assetId),
      }));
      setFeedback({ success: 'Document deleted successfully.' });
    } catch (err) {
      setFeedback({ error: err instanceof Error ? err.message : 'Failed to delete document' });
    }
  }

  function handlePaymentSuccess(updatedOrder: OrderRecord) {
    void loadOrders(true);
    setQueueState((prev) => ({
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
      void loadOrders(true);
      setFeedback(resolveRetryFeedback(order, res.resetCount));
    } catch (err) {
      setFeedback({ error: err instanceof Error ? err.message : 'Failed to retry print jobs' });
    } finally {
      setUpdatingId(null);
    }
  }

  return {
    ...queueState,
    loading,
    error: feedback.error ?? null,
    successMessage: feedback.success ?? null,
    updatingId,
    loadOrders: () => loadOrders(false),
    handleStatusChange,
    handleDeleteDocument,
    handlePaymentSuccess,
    handleRetryPrint,
    clearFeedback,
  };
}
