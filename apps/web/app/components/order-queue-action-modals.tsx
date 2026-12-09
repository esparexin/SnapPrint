'use client';

import React from 'react';
import { OrderRecord, OrderStatus, QuoteItemBreakdown } from '@snapprint/contracts';
import { OrderCancelModal } from './order-cancel-modal';
import { OrderDocumentPurgeModal } from './order-document-purge-modal';

export type OrderQueueConfirmAction = 'cancel' | null;

interface OrderQueueActionModalsProps {
  order: OrderRecord;
  confirmAction: OrderQueueConfirmAction;
  purgeTarget: QuoteItemBreakdown | null;
  purging: boolean;
  onCloseConfirm: () => void;
  onStatusChange: (orderId: string, newStatus: OrderStatus, confirmedHandover?: boolean) => void;
  onConfirmPurge: () => Promise<void>;
  onClosePurge: () => void;
}

export function OrderQueueActionModals({
  order,
  confirmAction,
  purgeTarget,
  purging,
  onCloseConfirm,
  onStatusChange,
  onConfirmPurge,
  onClosePurge,
}: OrderQueueActionModalsProps) {
  return (
    <>
      {confirmAction === 'cancel' && (
        <OrderCancelModal
          orderNumber={order.orderNumber}
          onConfirm={() => {
            onCloseConfirm();
            onStatusChange(order.orderId, 'cancelled');
          }}
          onClose={onCloseConfirm}
        />
      )}
      {purgeTarget && (
        <OrderDocumentPurgeModal
          filename={purgeTarget.filename}
          purging={purging}
          onConfirm={onConfirmPurge}
          onClose={onClosePurge}
        />
      )}
    </>
  );
}
