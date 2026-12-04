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
  resolveStatusFeedback,
  resolveStatusUpdateError,
} from './operator-queue-feedback';
import { useAutoDismiss } from './use-auto-dismiss';

export const ORDERS_PAGE_SIZE = 20;

export function useOperatorQueue(studioId: string, statusFilter: OrderQueueFilterTab, page = 1) {
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  useAutoDismiss(successMessage, () => setSuccessMessage(null));

  const clearFeedback = useCallback(() => {
    setError(null);
    setSuccessMessage(null);
  }, []);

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
        setOrders(res.orders);
        setTotalCount(res.totalCount);
      } catch (err) {
        if (!silent) setError(err instanceof Error ? err.message : 'Failed to load order queue');
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [studioId, statusFilter, page, clearFeedback]
  );

  useEffect(() => {
    void loadOrders(false);
    const interval = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible')
        void loadOrders(true);
    }, 15000);
    return () => clearInterval(interval);
  }, [loadOrders]);

  async function handleStatusChange(
    orderId: string,
    newStatus: OrderStatus,
    confirmedHandover?: boolean,
    confirmUnpaidPrint?: boolean
  ): Promise<boolean> {
    setUpdatingId(orderId);
    clearFeedback();
    try {
      const updated = await updateOperatorOrderStatus(
        studioId,
        orderId,
        newStatus,
        undefined,
        confirmedHandover,
        confirmUnpaidPrint
      );
      void loadOrders(true);
      const feedback = resolveStatusFeedback(updated, newStatus);
      if (feedback.error) setError(feedback.error);
      else if (feedback.success) setSuccessMessage(feedback.success);
      return true;
    } catch (err) {
      setError(resolveStatusUpdateError(err));
      return false;
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleDeleteDocument(orderId: string, assetId: string) {
    setError(null);
    try {
      await deleteOperatorOrderDocument(studioId, orderId, assetId);
      setOrders((prev) => applyDeletedAssetToOrders(prev, orderId, assetId));
      setSuccessMessage('Document deleted successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete document');
    }
  }

  function handlePaymentSuccess(updatedOrder: OrderRecord) {
    void loadOrders(true);
    setOrders((prev) => prev.map((o) => (o.orderId === updatedOrder.orderId ? updatedOrder : o)));
    setSuccessMessage(
      updatedOrder.status === 'processing'
        ? `Payment recorded & order #${updatedOrder.orderNumber} dispatched to printer.`
        : `Payment recorded for order #${updatedOrder.orderNumber}.`
    );
  }

  async function handleRetryPrint(order: OrderRecord) {
    setUpdatingId(order.orderId);
    clearFeedback();
    try {
      const res = await retryOperatorOrderPrint(studioId, order.orderId);
      void loadOrders(true);
      const count = res.resetCount;
      if (count === 0)
        setError(`Order #${order.orderNumber}: 0 print jobs queued. Check printer status & specs.`);
      else setSuccessMessage(`Order #${order.orderNumber}: ${count} print job(s) queued.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to retry print jobs');
    } finally {
      setUpdatingId(null);
    }
  }

  return {
    orders,
    totalCount,
    loading,
    error,
    successMessage,
    updatingId,
    loadOrders: () => loadOrders(false),
    handleStatusChange,
    handleDeleteDocument,
    handlePaymentSuccess,
    handleRetryPrint,
    clearFeedback,
  };
}
