'use client';

import React, { useState } from 'react';
import { OrderRecord, OrderStatus, QuoteItemBreakdown } from '@snapprint/contracts';
import { isDocumentAccessible, isOrderEligibleForPayment } from '@snapprint/domain';
import { CheckIcon } from './order-queue-icons';
import { OrderQueueActionModals, OrderQueueConfirmAction } from './order-queue-action-modals';
import { OrderQueueMoreMenu } from './order-queue-more-menu';
import { getOrderQueueBtnStyle, orderQueueActionBtn, orderTableStyles } from './order-queue-styles';

interface OrderQueueActionsProps {
  order: OrderRecord;
  updating: boolean;
  unavailableAssetIds?: Set<string>;
  retentionNowMs?: number;
  onStatusChange: (orderId: string, newStatus: OrderStatus, confirmedHandover?: boolean) => void;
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
  retentionNowMs,
  onStatusChange,
  onCollectPayment,
  onRecordPayment,
  onRequestHandover,
  onRetryPrint,
  onPreviewItem,
  onDeleteDocument,
}: OrderQueueActionsProps) {
  const [confirmAction, setConfirmAction] = useState<OrderQueueConfirmAction>(null);
  const [purgeTarget, setPurgeTarget] = useState<QuoteItemBreakdown | null>(null);
  const [purging, setPurging] = useState(false);

  const handlePayment = onCollectPayment || onRecordPayment;
  const isEligibleForPayment = isOrderEligibleForPayment(order) && Boolean(handlePayment);
  const isPaid = (order.paymentStatus ?? 'UNPAID') === 'PAID';
  const hasExpiredItem = order.items.some((item) => !isDocumentAccessible(item, retentionNowMs));
  const showPrintNow =
    order.status === 'submitted' && !hasExpiredItem && (isPaid || isEligibleForPayment);
  const showLegacyCollectPayment =
    (order.status === 'processing' || order.status === 'ready') && isEligibleForPayment;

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

  const handlePrintNowClick = () => {
    if (isPaid) {
      onStatusChange(order.orderId, 'processing');
    } else {
      handlePayment?.(order);
    }
  };

  return (
    <div style={orderTableStyles.actionsRow}>
      {showPrintNow && (
        <button
          type="button"
          onClick={handlePrintNowClick}
          disabled={updating}
          title={isPaid ? 'Dispatch paid order to printer' : 'Confirm payment and start printing'}
          style={getOrderQueueBtnStyle('#0284c7', '#0369a1', updating)}
        >
          {updating ? (isPaid ? 'Dispatching...' : 'Processing...') : 'Print Now'}
        </button>
      )}

      {showLegacyCollectPayment && (
        <button
          type="button"
          onClick={() => handlePayment?.(order)}
          disabled={updating}
          title="Collect counter payment"
          style={{ ...orderQueueActionBtn, backgroundColor: '#16a34a' }}
        >
          Collect Payment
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
        retentionNowMs={retentionNowMs}
        allowRetryPrint={isPaid && !hasExpiredItem}
        onStatusChange={onStatusChange}
        onRetryPrint={onRetryPrint}
        onPreviewItem={onPreviewItem}
        canPurgeDocument={Boolean(onDeleteDocument)}
        onRequestPurge={setPurgeTarget}
        onOpenCancelModal={() => setConfirmAction('cancel')}
      />
      <OrderQueueActionModals
        order={order}
        confirmAction={confirmAction}
        purgeTarget={purgeTarget}
        purging={purging}
        onCloseConfirm={() => setConfirmAction(null)}
        onStatusChange={onStatusChange}
        onConfirmPurge={handleConfirmPurge}
        onClosePurge={() => !purging && setPurgeTarget(null)}
      />
    </div>
  );
}
