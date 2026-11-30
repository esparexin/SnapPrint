'use client';

import React, { useState } from 'react';
import { OrderRecord, OrderStatus } from '@snapprint/contracts';
import { isOrderEligibleForPayment } from '@snapprint/domain';
import { OrderCancelModal } from './order-cancel-modal';
import { CancelIcon, CheckIcon, RetryIcon } from './order-queue-icons';
import { getOrderQueueBtnStyle, orderQueueActionBtn } from './order-queue-styles';

interface OrderQueueActionsProps {
  order: OrderRecord;
  updating: boolean;
  onStatusChange: (orderId: string, newStatus: OrderStatus) => void;
  onCollectPayment?: (order: OrderRecord) => void;
  onRecordPayment?: (order: OrderRecord) => void;
  onRequestHandover?: (order: OrderRecord) => void;
  onRetryPrint?: (order: OrderRecord) => void;
}

export function OrderQueueActions({
  order,
  updating,
  onStatusChange,
  onCollectPayment,
  onRecordPayment,
  onRequestHandover,
  onRetryPrint,
}: OrderQueueActionsProps) {
  const [showCancelModal, setShowCancelModal] = useState(false);
  const handlePayment = onCollectPayment || onRecordPayment;
  const canCollect = isOrderEligibleForPayment(order) && Boolean(handlePayment);

  return (
    <div
      style={{
        display: 'flex',
        gap: '5px',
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

      {order.status === 'processing' && (
        <button
          type="button"
          onClick={() => onStatusChange(order.orderId, 'ready')}
          disabled={updating}
          style={getOrderQueueBtnStyle('#d97706', '#b45309', updating)}
        >
          <CheckIcon size={12} style={{ marginRight: '3px' }} />
          {updating ? 'Updating...' : 'Mark Ready'}
        </button>
      )}

      {order.status === 'processing' && onRetryPrint && (
        <button
          type="button"
          onClick={() => onRetryPrint(order)}
          disabled={updating}
          title="Retry printing"
          style={getOrderQueueBtnStyle('#0284c7', '#0369a1', updating)}
        >
          <RetryIcon size={11} style={{ marginRight: '3px' }} />
          Retry Print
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

      {order.status !== 'completed' && order.status !== 'cancelled' && (
        <button
          type="button"
          onClick={() => setShowCancelModal(true)}
          disabled={updating}
          title={`Cancel order ${order.orderNumber}`}
          aria-label={`Cancel order ${order.orderNumber}`}
          style={{
            ...orderQueueActionBtn,
            backgroundColor: '#fff',
            color: '#b91c1c',
            border: '1px solid #fca5a5',
            cursor: updating ? 'not-allowed' : 'pointer',
            opacity: updating ? 0.6 : 1,
          }}
        >
          <CancelIcon size={11} style={{ marginRight: '3px' }} />
          Cancel
        </button>
      )}

      {showCancelModal && (
        <OrderCancelModal
          orderNumber={order.orderNumber}
          onConfirm={() => (setShowCancelModal(false), onStatusChange(order.orderId, 'cancelled'))}
          onClose={() => setShowCancelModal(false)}
        />
      )}
    </div>
  );
}
