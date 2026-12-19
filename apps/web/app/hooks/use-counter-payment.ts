'use client';

import { useRef, useState } from 'react';
import { OrderRecord } from '@snapprint/contracts';
import { PaymentApiError, recordOperatorCounterPayment } from '../../src/payment-client';

export function shouldReconcilePaymentError(err: unknown): boolean {
  if (!(err instanceof PaymentApiError)) return false;
  if (err.statusCode === 0 || err.statusCode >= 500 || err.statusCode === 409) return true;
  return (
    err.code === 'ORDER_ALREADY_PAID' ||
    err.code === 'ORDER_ALREADY_FULLY_PAID' ||
    err.code === 'PAYMENT_IN_PROGRESS'
  );
}

export function useCounterPayment(params: {
  studioId: string;
  order: OrderRecord;
  onClose: () => void;
  onPaymentSuccess: (updatedOrder: OrderRecord) => void;
  onReconcileOrder?: (orderId: string) => Promise<OrderRecord | null>;
}) {
  const { studioId, order, onClose, onPaymentSuccess, onReconcileOrder } = params;
  const [liveOrder, setLiveOrder] = useState<OrderRecord>(order);
  const [method, setMethod] = useState<'counter_cash' | 'counter_upi'>('counter_cash');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submitLockRef = useRef(false);

  const remainingMinor = Math.max(0, liveOrder.totalAmountMinor - (liveOrder.paidAmountMinor ?? 0));
  const formattedRemaining = (remainingMinor / 100).toFixed(2);
  const isCancelled = liveOrder.status === 'cancelled';
  const isAlreadyPaid = (liveOrder.paymentStatus ?? 'UNPAID') === 'PAID' || remainingMinor === 0;

  async function submitPayment() {
    if (submitLockRef.current || submitting) return;
    setError(null);
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return setError('You appear to be offline. Reconnect before recording counter payments.');
    }
    if (isCancelled) return setError('Cannot collect payment for a cancelled order.');
    if (isAlreadyPaid) return onPaymentSuccess(liveOrder), onClose();

    submitLockRef.current = true;
    setSubmitting(true);
    try {
      const res = await recordOperatorCounterPayment(studioId, liveOrder.orderId, {
        method,
        amountMinor: remainingMinor,
      });
      onPaymentSuccess(res.order);
      onClose();
    } catch (err) {
      if (onReconcileOrder && shouldReconcilePaymentError(err)) {
        const reconciled = await onReconcileOrder(liveOrder.orderId).catch(() => null);
        if (reconciled) {
          setLiveOrder(reconciled);
          if ((reconciled.paymentStatus ?? 'UNPAID') === 'PAID') {
            onPaymentSuccess(reconciled);
            onClose();
            return;
          }
          setError('Order state refreshed. Please review the remaining balance before retrying.');
          return;
        }
      }
      setError(err instanceof Error ? err.message : 'Failed to collect counter payment');
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  }

  return {
    liveOrder,
    formattedRemaining,
    isCancelled,
    method,
    setMethod,
    submitting,
    error,
    submitPayment,
  };
}
