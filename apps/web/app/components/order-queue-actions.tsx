'use client';

import React, { useState } from 'react';
import { OrderRecord, OrderStatus, QuoteItemBreakdown } from '@snapprint/contracts';
import { isOrderEligibleForPayment } from '@snapprint/domain';
import { OrderCancelModal } from './order-cancel-modal';
import { OrderDocumentPurgeModal } from './order-document-purge-modal';
import { CheckIcon } from './order-queue-icons';
import { OrderQueueMoreMenu } from './order-queue-more-menu';
import { getOrderQueueBtnStyle, orderQueueActionBtn } from './order-queue-styles';

interface OrderQueueActionsProps {
  order: OrderRecord;
  updating: boolean;
  unavailableAssetIds?: Set<string>;
  onStatusChange: (orderId: string, newStatus: OrderStatus) => void;
  onCollectPayment?: (order: OrderRecord) => void;
  onRecordPayment?: (order: OrderRecord) => void;
  onRequestHandover?: (order: OrderRecord) => void;
  onRetryPrint?: (order: OrderRecord) => void;
  onPreviewItem?: (order: OrderRecord, item: QuoteItemBreakdown) => void;
  onDeleteDocument?: (orderId: string, assetId: string) => Promise<void>;
}

export function OrderQueueActions({
  order,
  updating,
  unavailableAssetIds,
  onStatusChange,
  onCollectPayment,
  onRecordPayment,
  onRequestHandover,
  onRetryPrint,
  onPreviewItem,
  onDeleteDocument,
}: OrderQueueActionsProps) {
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [purgeTarget, setPurgeTarget] = useState<QuoteItemBreakdown | null>(null);
  const [purging, setPurging] = useState(false);
  const handlePayment = onCollectPayment || onRecordPayment;
  const canCollect = isOrderEligibleForPayment(order) && Boolean(handlePayment);

  const handleConfirmPurge = async () => {
    if (!purgeTarget || !onDeleteDocument) return;
    setPurging(true);
    try {
      await onDeleteDocument(order.orderId, purgeTarget.assetId);
      setPurgeTarget(null);
    } finally {
      setPurging(false);
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        gap: '6px',
        flexWrap: 'nowrap',
        justifyContent: 'flex-end',
        alignItems: 'center',
      }}
    >
      {canCollect && (
        <button
          type="button"
          onClick={() => handlePayment?.(order)}
          disabled={updating}
          title="Collect counter payment"
          style={{ ...orderQueueActionBtn, backgroundColor: '#16a34a' }}
        >
          <span style={{ fontWeight: 800, marginRight: '3px' }}>₹</span>
          Collect Payment
        </button>
      )}

      {order.status === 'submitted' && (
        <button
          type="button"
          onClick={() => onStatusChange(order.orderId, 'processing')}
          disabled={updating}
          style={getOrderQueueBtnStyle('#0284c7', '#0369a1', updating)}
        >
          {updating ? 'Dispatching...' : 'Start Printing'}
        </button>
      )}

      {order.status === 'ready' && (
        <button
          type="button"
          onClick={() =>
            onRequestHandover
              ? onRequestHandover(order)
              : onStatusChange(order.orderId, 'completed')
          }
          disabled={updating}
          style={getOrderQueueBtnStyle('#15803d', '#166534', updating)}
        >
          <CheckIcon size={12} style={{ marginRight: '3px' }} />
          {updating ? 'Completing...' : 'Complete Order'}
        </button>
      )}

      <OrderQueueMoreMenu
        order={order}
        updating={updating}
        unavailableAssetIds={unavailableAssetIds}
        onStatusChange={onStatusChange}
        onRetryPrint={onRetryPrint}
        onPreviewItem={onPreviewItem}
        canPurgeDocument={Boolean(onDeleteDocument)}
        onRequestPurge={setPurgeTarget}
        onOpenCancelModal={() => setShowCancelModal(true)}
      />

      {showCancelModal && (
        <OrderCancelModal
          orderNumber={order.orderNumber}
          onConfirm={() => {
            setShowCancelModal(false);
            onStatusChange(order.orderId, 'cancelled');
          }}
          onClose={() => setShowCancelModal(false)}
        />
      )}

      {purgeTarget && (
        <OrderDocumentPurgeModal
          filename={purgeTarget.filename}
          purging={purging}
          onConfirm={handleConfirmPurge}
          onClose={() => !purging && setPurgeTarget(null)}
        />
      )}
    </div>
  );
}
