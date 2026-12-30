import { useCallback, useEffect, useState } from 'react';
import { OrderListResponse, OrderRecord, OrderStatus } from '@snapprint/contracts';
import { fetchOperatorOrderQueue } from '../../src/order-client';
import type { OrderQueueFilterTab } from '../components/order-queue-filter-bar';
import { resolvePaymentSuccessMessage, resolveQueueError } from './operator-queue-feedback';
import {
  performQueueDocumentDelete,
  performQueueRetryPrint,
  performQueueStatusChange,
} from './operator-queue-mutations';
import { browserRequests } from '../../src/request-store';
import {
  invalidateOperatorMutation,
  operatorRequestKey,
  ORDER_POLL_MS,
  STUDIO_RECONCILE_MS,
} from '../../src/operator-requests';
import { useAutoDismiss } from './use-auto-dismiss';
import { useDebouncedValue } from './use-debounced-value';
import { useServerRequest } from './use-server-request';

export const ORDERS_PAGE_SIZE = 20;

export function useOperatorQueue(
  studioId: string,
  statusFilter: OrderQueueFilterTab,
  page: number,
  active: boolean,
  live: boolean,
  searchTerm = '',
  onPageClamp?: (nextPage: number) => void
) {
  const { debouncedValue: debouncedSearch } = useDebouncedValue(searchTerm);
  const skip = Math.max(0, page - 1) * ORDERS_PAGE_SIZE;
  const key = operatorRequestKey(
    studioId,
    'orders',
    statusFilter,
    ORDERS_PAGE_SIZE,
    skip,
    debouncedSearch
  );
  const queue = useServerRequest(
    active ? key : null,
    (signal) =>
      fetchOperatorOrderQueue(
        studioId,
        statusFilter === 'all' ? undefined : statusFilter,
        { limit: ORDERS_PAGE_SIZE, skip, search: debouncedSearch || undefined },
        signal
      ),
    {
      staleMs: ORDER_POLL_MS,
      pollMs: live ? STUDIO_RECONCILE_MS : ORDER_POLL_MS,
      keepPrevious: true,
      retainScope: studioId,
    }
  );
  const data = queue.data ?? browserRequests.snapshot<OrderListResponse>(key).data;

  useEffect(() => {
    if (!data || !onPageClamp) return;
    const totalPages = Math.max(1, Math.ceil(data.totalCount / ORDERS_PAGE_SIZE));
    if (page > totalPages) onPageClamp(totalPages);
  }, [data, page, onPageClamp]);
  const [feedback, setFeedback] = useState<{ error?: string | null; success?: string | null }>({});
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  useAutoDismiss(feedback.success ?? null, () => setFeedback((f) => ({ ...f, success: null })));
  const clearFeedback = useCallback(() => setFeedback({}), []);
  const mutationCtx = { studioId, key, setFeedback, setUpdatingId };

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
    handleStatusChange: (orderId: string, newStatus: OrderStatus, confirmedHandover?: boolean) =>
      performQueueStatusChange(mutationCtx, orderId, newStatus, confirmedHandover),
    handleDeleteDocument: (orderId: string, assetId: string) =>
      performQueueDocumentDelete(mutationCtx, orderId, assetId),
    handlePaymentSuccess: (updatedOrder: OrderRecord) => {
      invalidateOperatorMutation(key, 'orders', 'jobs', 'metrics');
      browserRequests.update<OrderListResponse>(key, (prev) => ({
        ...prev,
        orders: prev.orders.map((o) => (o.orderId === updatedOrder.orderId ? updatedOrder : o)),
      }));
      setFeedback({ success: resolvePaymentSuccessMessage(updatedOrder) });
    },
    handleRetryPrint: (order: OrderRecord) => performQueueRetryPrint(mutationCtx, order),
    clearFeedback,
  };
}
