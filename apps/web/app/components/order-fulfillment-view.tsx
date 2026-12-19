'use client';

import React, { useContext, useState } from 'react';
import { OrderRecord, QuoteItemBreakdown } from '@snapprint/contracts';
import { ORDERS_PAGE_SIZE, useOperatorQueue } from '../hooks/use-operator-queue';
import { useSharedRetentionClock } from '../hooks/use-shared-retention-clock';
import { StudioLiveContext } from '../hooks/use-studio-live-sync';
import { browserRequests } from '../../src/request-store';
import { operatorRequestKey } from '../../src/operator-requests';
import { OrderFulfillmentHeader } from './order-fulfillment-header';
import { OrderFulfillmentList } from './order-fulfillment-list';
import { OrderFulfillmentOverlays } from './order-fulfillment-overlays';
import { OrderQueueFilterBar, OrderQueueFilterTab } from './order-queue-filter-bar';
import { OrderQueuePagination } from './order-queue-pagination';
import { PrintQueuePanel } from './print-queue-panel';

export interface OrderFulfillmentViewProps {
  studioId: string;
  studioName: string;
  onClose?: () => void;
}

export function OrderFulfillmentView({ studioId, studioName, onClose }: OrderFulfillmentViewProps) {
  const [activeTab, setActiveTab] = useState<'orders' | 'print_queue'>('orders');
  const [statusFilter, setStatusFilter] = useState<OrderQueueFilterTab>('open');
  const [page, setPage] = useState(1);
  const [paymentOrder, setPaymentOrder] = useState<OrderRecord | null>(null);
  const [handoverOrder, setHandoverOrder] = useState<OrderRecord | null>(null);
  const [previewTarget, setPreviewTarget] = useState<{
    order: OrderRecord;
    item: QuoteItemBreakdown;
  } | null>(null);
  const [unavailableAssetIds, setUnavailableAssetIds] = useState<Set<string>>(new Set());

  const { isLiveConnected, muted, toggleMute } = useContext(StudioLiveContext);
  const {
    orders,
    totalCount,
    serverTime,
    loading,
    error,
    successMessage,
    updatingId,
    loadOrders,
    reconcileOrder,
    handleStatusChange,
    handleDeleteDocument,
    handlePaymentSuccess,
    handleRetryPrint,
    clearFeedback,
  } = useOperatorQueue(studioId, statusFilter, page, activeTab === 'orders', isLiveConnected);
  const retentionNowMs = useSharedRetentionClock(serverTime);

  async function handleConfirmHandover() {
    if (!handoverOrder) return;
    if (await handleStatusChange(handoverOrder.orderId, 'completed', true)) setHandoverOrder(null);
  }
  async function onDeleteDocument(orderId: string, assetId: string) {
    if (!(await handleDeleteDocument(orderId, assetId))) return;
    if (previewTarget?.item.assetId === assetId)
      setPreviewTarget((prev) =>
        prev ? { ...prev, item: { ...prev.item, isDeleted: true } } : null
      );
  }

  return (
    <div
      className="portal-section-card portal-orders-card"
      style={{ display: 'flex', flexDirection: 'column' }}
    >
      <OrderFulfillmentHeader
        studioName={studioName}
        orderCount={totalCount}
        loading={loading}
        activeTab={activeTab}
        isLiveConnected={isLiveConnected}
        soundMuted={muted}
        onSelectTab={setActiveTab}
        onToggleSound={toggleMute}
        onRefresh={() =>
          activeTab === 'orders'
            ? loadOrders()
            : browserRequests.invalidate(operatorRequestKey(studioId, 'jobs'))
        }
        onClose={onClose}
      />
      {activeTab === 'print_queue' ? (
        <PrintQueuePanel studioId={studioId} live={isLiveConnected} />
      ) : (
        <>
          <OrderQueueFilterBar
            statusFilter={statusFilter}
            onSelectStatus={(st) => (setStatusFilter(st), setPage(1))}
          />
          <OrderFulfillmentList
            orders={orders}
            loading={loading}
            error={error}
            successMessage={successMessage}
            updatingId={updatingId}
            unavailableAssetIds={unavailableAssetIds}
            retentionNowMs={retentionNowMs}
            onStatusChange={handleStatusChange}
            onCollectPayment={setPaymentOrder}
            onRecordPayment={setPaymentOrder}
            onRequestHandover={setHandoverOrder}
            onPreviewItem={(ord, it) => setPreviewTarget({ order: ord, item: it })}
            onDeleteDocument={onDeleteDocument}
            onRetryPrint={handleRetryPrint}
            onDismissError={clearFeedback}
            onDismissSuccess={clearFeedback}
          />
          <OrderQueuePagination
            page={page}
            pageSize={ORDERS_PAGE_SIZE}
            totalCount={totalCount}
            loading={loading}
            onPageChange={setPage}
          />
        </>
      )}
      <OrderFulfillmentOverlays
        studioId={studioId}
        paymentOrder={paymentOrder}
        handoverOrder={handoverOrder}
        previewTarget={previewTarget}
        retentionNowMs={retentionNowMs}
        onClosePayment={() => setPaymentOrder(null)}
        onPaymentSuccess={handlePaymentSuccess}
        onReconcileOrder={reconcileOrder}
        onCloseHandover={() => setHandoverOrder(null)}
        onConfirmHandover={handleConfirmHandover}
        onClosePreview={() => setPreviewTarget(null)}
        onDeleteDocument={onDeleteDocument}
        onUnavailable={(assetId) =>
          setUnavailableAssetIds((prev) => (prev.has(assetId) ? prev : new Set(prev).add(assetId)))
        }
      />
    </div>
  );
}
