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
  const [searchTerm, setSearchTerm] = useState('');
  const [page, setPage] = useState(1);
  const [paymentOrder, setPaymentOrder] = useState<OrderRecord | null>(null);
  const [handoverOrder, setHandoverOrder] = useState<OrderRecord | null>(null);
  const [previewTarget, setPreviewTarget] = useState<{
    order: OrderRecord;
    item: QuoteItemBreakdown;
  } | null>(null);
  const [unavailableAssetIds, setUnavailableAssetIds] = useState<Set<string>>(new Set());
  const { isLiveConnected, muted, toggleMute } = useContext(StudioLiveContext);
  const q = useOperatorQueue(
    studioId,
    statusFilter,
    page,
    activeTab === 'orders',
    isLiveConnected,
    searchTerm,
    setPage
  );
  const retentionNowMs = useSharedRetentionClock(q.serverTime);

  async function handleConfirmHandover() {
    if (handoverOrder && (await q.handleStatusChange(handoverOrder.orderId, 'completed', true))) {
      setHandoverOrder(null);
    }
  }
  async function onDeleteDocument(orderId: string, assetId: string) {
    if (
      (await q.handleDeleteDocument(orderId, assetId)) &&
      previewTarget?.item.assetId === assetId
    ) {
      setPreviewTarget((prev) =>
        prev ? { ...prev, item: { ...prev.item, isDeleted: true } } : null
      );
    }
  }

  return (
    <div
      className="portal-section-card portal-orders-card"
      style={{ display: 'flex', flexDirection: 'column' }}
    >
      <OrderFulfillmentHeader
        studioName={studioName}
        orderCount={q.totalCount}
        loading={q.loading}
        activeTab={activeTab}
        isLiveConnected={isLiveConnected}
        soundMuted={muted}
        onSelectTab={setActiveTab}
        onToggleSound={toggleMute}
        onRefresh={() =>
          activeTab === 'orders'
            ? q.loadOrders()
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
            searchTerm={searchTerm}
            onSearchChange={(val) => (setSearchTerm(val), setPage(1))}
          />
          <OrderFulfillmentList
            orders={q.orders}
            loading={q.loading}
            error={q.error}
            successMessage={q.successMessage}
            updatingId={q.updatingId}
            unavailableAssetIds={unavailableAssetIds}
            retentionNowMs={retentionNowMs}
            onStatusChange={q.handleStatusChange}
            onCollectPayment={setPaymentOrder}
            onRecordPayment={setPaymentOrder}
            onRequestHandover={setHandoverOrder}
            onPreviewItem={(ord, it) => setPreviewTarget({ order: ord, item: it })}
            onDeleteDocument={onDeleteDocument}
            onRetryPrint={q.handleRetryPrint}
            onDismissError={q.clearFeedback}
            onDismissSuccess={q.clearFeedback}
          />
          <OrderQueuePagination
            page={page}
            pageSize={ORDERS_PAGE_SIZE}
            totalCount={q.totalCount}
            loading={q.loading}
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
        onPaymentSuccess={q.handlePaymentSuccess}
        onReconcileOrder={q.reconcileOrder}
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
