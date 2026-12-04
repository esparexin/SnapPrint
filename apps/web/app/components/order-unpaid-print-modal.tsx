'use client';

import React from 'react';
import { OrderRecord } from '@snapprint/contracts';
import { ConfirmModal } from './confirm-modal';

interface OrderUnpaidPrintModalProps {
  order: OrderRecord;
  onConfirm: () => void;
  onClose: () => void;
}

export function OrderUnpaidPrintModal({ order, onConfirm, onClose }: OrderUnpaidPrintModalProps) {
  const statusLabel = order.paymentStatus === 'PARTIALLY_PAID' ? 'PARTIALLY PAID' : 'NOT PAID';
  const remainingInr = (
    Math.max(0, order.totalAmountMinor - (order.paidAmountMinor ?? 0)) / 100
  ).toFixed(2);

  return (
    <ConfirmModal
      isOpen
      isNested
      title="Order Not Paid — Print Anyway?"
      message={
        <span>
          Order <strong>{order.orderNumber}</strong> is <strong>{statusLabel}</strong> (Balance due:
          ₹{remainingInr}). Do you want to send this order to the printer anyway?
        </span>
      }
      confirmLabel="Yes, Print Anyway"
      cancelLabel="No, Cancel"
      variant="primary"
      onConfirm={onConfirm}
      onClose={onClose}
    />
  );
}
