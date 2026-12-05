'use client';

import React, { useState } from 'react';
import { OrderRecord, QuoteItemBreakdown } from '@snapprint/contracts';
import { ORDERS_PAGE_SIZE, useOperatorQueue } from '../hooks/use-operator-queue';
import { useOrderPaymentSync } from '../hooks/use-order-payment-sync';
import { useStudioLiveSync } from '../hooks/use-studio-live-sync';
import { OrderFulfillmentHeader } from './order-fulfillment-header';
import { OrderFulfillmentList } from './order-fulfillment-list';
import { OrderFulfillmentOverlays } from './order-fulfillment-overlays';
import { OrderQueueFilterBar, OrderQueueFilterTab } from './order-queue-filter-bar';
import { OrderQueuePagination } from './order-queue-pagination';
import { PrintQueuePanel } from './print-queue-panel';

export interface OrderFulfillmentViewProps {
  studioId: string;
  studioName: string;
  operatorRole?: string;
  paymentPolicy?: 'payment_required' | 'pay_at_counter';
  onClose?: () => void;
}

export function OrderFulfillmentView({
  studioId,
  studioName,
  operatorRole,
  paymentPolicy,
  onClose,
}: OrderFulfillmentViewProps) {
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

  const {
    orders,
    totalCount,
    loading,
    error,
    successMessage,
    updatingId,
    loadOrders,
    handleStatusChange,
    handleDeleteDocument,
    handlePaymentSuccess,
    handleRetryPrint,
    clearFeedback,
  } = useOperatorQueue(studioId, statusFilter, page);

  const { isLiveConnected, muted, toggleMute, queueRefreshKey, bumpQueueRefresh } =
    useStudioLiveSync(studioId, loadOrders);
  const { syncingOrderId, syncMessage, syncError, handleSyncPayment, clearSyncFeedback } =
    useOrderPaymentSync(studioId, loadOrders);

  const clearAllFeedback = () => (clearFeedback(), clearSyncFeedback());
  async function handleConfirmHandover() {
    if (!handoverOrder) return;
    if (await handleStatusChange(handoverOrder.orderId, 'completed', true)) setHandoverOrder(null);
  }
  async function onDeleteDocument(orderId: string, assetId: string) {
    await handleDeleteDocument(orderId, assetId);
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
        onRefresh={() => (void loadOrders(), bumpQueueRefresh())}
        onClose={onClose}
      />
      {activeTab === 'print_queue' ? (
        <PrintQueuePanel studioId={studioId} refreshSignal={queueRefreshKey} />
      ) : (
        <>
          <OrderQueueFilterBar
            statusFilter={statusFilter}
            onSelectStatus={(st) => (setStatusFilter(st), setPage(1))}
          />
          <OrderFulfillmentList
            orders={orders}
            loading={loading}
            error={error || syncError}
            successMessage={successMessage || syncMessage}
            updatingId={updatingId || syncingOrderId}
            unavailableAssetIds={unavailableAssetIds}
            operatorRole={operatorRole}
            paymentPolicy={paymentPolicy}
            onStatusChange={handleStatusChange}
            onCollectPayment={setPaymentOrder}
            onRecordPayment={setPaymentOrder}
            onSyncPayment={handleSyncPayment}
            onRequestHandover={setHandoverOrder}
            onPreviewItem={(ord, it) => setPreviewTarget({ order: ord, item: it })}
            onDeleteDocument={onDeleteDocument}
            onRetryPrint={handleRetryPrint}
            onDismissError={clearAllFeedback}
            onDismissSuccess={clearAllFeedback}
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
        onClosePayment={() => setPaymentOrder(null)}
        onPaymentSuccess={handlePaymentSuccess}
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
