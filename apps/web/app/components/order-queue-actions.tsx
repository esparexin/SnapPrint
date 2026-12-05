'use client';

import React, { useState } from 'react';
import { OrderRecord, OrderStatus, QuoteItemBreakdown } from '@snapprint/contracts';
import { isOrderEligibleForPayment, isOrderStartPrintAllowed } from '@snapprint/domain';
import { CheckIcon } from './order-queue-icons';
import { OrderQueueActionModals, OrderQueueConfirmAction } from './order-queue-action-modals';
import { OrderQueueMoreMenu } from './order-queue-more-menu';
import { getOrderQueueBtnStyle, orderQueueActionBtn, orderTableStyles } from './order-queue-styles';

interface OrderQueueActionsProps {
  order: OrderRecord;
  updating: boolean;
  unavailableAssetIds?: Set<string>;
  operatorRole?: string;
  paymentPolicy?: 'payment_required' | 'pay_at_counter';
  onStatusChange: (
    orderId: string,
    newStatus: OrderStatus,
    confirmedHandover?: boolean,
    confirmUnpaidPrint?: boolean
  ) => void;
  onCollectPayment?: (order: OrderRecord) => void;
  onRecordPayment?: (order: OrderRecord) => void;
  onSyncPayment?: (orderId: string) => void;
  onRequestHandover?: (order: OrderRecord) => void;
  onRetryPrint?: (order: OrderRecord) => void;
  onPreviewItem?: (order: OrderRecord, item: QuoteItemBreakdown) => void;
  onDeleteDocument?: (orderId: string, assetId: string) => Promise<void>;
}

export function OrderQueueActions({
  order,
  updating,
  unavailableAssetIds,
  operatorRole,
  paymentPolicy,
  onStatusChange,
  onCollectPayment,
  onRecordPayment,
  onSyncPayment,
  onRequestHandover,
  onRetryPrint,
  onPreviewItem,
  onDeleteDocument,
}: OrderQueueActionsProps) {
  const [confirmAction, setConfirmAction] = useState<OrderQueueConfirmAction>(null);
  const [purgeTarget, setPurgeTarget] = useState<QuoteItemBreakdown | null>(null);
  const [purging, setPurging] = useState(false);
  const handlePayment = onCollectPayment || onRecordPayment;
  const canCollect = isOrderEligibleForPayment(order) && Boolean(handlePayment);
  const canStartPrint = isOrderStartPrintAllowed(order.paymentStatus, paymentPolicy, operatorRole);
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
  const onStartClick = () =>
    (order.paymentStatus ?? 'UNPAID') === 'PAID'
      ? onStatusChange(order.orderId, 'processing')
      : setConfirmAction('unpaid_print');
  const startTitle = canStartPrint ? undefined : 'Payment required (owner override required)';

  return (
    <div style={orderTableStyles.actionsRow}>
      {canCollect && (
        <>
          <button
            type="button"
            onClick={() => handlePayment?.(order)}
            disabled={updating}
            title="Collect counter payment"
            style={{ ...orderQueueActionBtn, backgroundColor: '#16a34a' }}
          >
            ₹ Collect Payment
          </button>
          {onSyncPayment && (
            <button
              type="button"
              onClick={() => onSyncPayment(order.orderId)}
              disabled={updating}
              title="Verify Razorpay payment status"
              style={getOrderQueueBtnStyle('#475569', '#334155', updating)}
            >
              {updating ? 'Checking...' : 'Verify Pay'}
            </button>
          )}
        </>
      )}

      {order.status === 'submitted' && (
        <button
          type="button"
          onClick={onStartClick}
          disabled={updating || !canStartPrint}
          title={startTitle}
          style={getOrderQueueBtnStyle('#0284c7', '#0369a1', updating || !canStartPrint)}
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
        allowRetryPrint={canStartPrint}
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
