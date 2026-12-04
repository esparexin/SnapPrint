'use client';

import { useCallback, useState } from 'react';
import { syncOperatorOrderPayment } from '../../src/payment-client';

export function useOrderPaymentSync(studioId: string, onRefreshOrders: () => Promise<void>) {
  const [syncingOrderId, setSyncingOrderId] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const clearSyncFeedback = useCallback(() => {
    setSyncMessage(null);
    setSyncError(null);
  }, []);

  const handleSyncPayment = useCallback(
    async (orderId: string) => {
      setSyncingOrderId(orderId);
      setSyncError(null);
      setSyncMessage(null);
      try {
        const res = await syncOperatorOrderPayment(studioId, orderId);
        if (res.synced) {
          setSyncMessage(`Payment verified for #${res.order.orderNumber} and queued for print.`);
          await onRefreshOrders();
        } else {
          setSyncMessage('No captured Razorpay payment found yet for this order.');
        }
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : 'Failed to verify payment');
      } finally {
        setSyncingOrderId(null);
      }
    },
    [studioId, onRefreshOrders]
  );

  return { syncingOrderId, syncMessage, syncError, handleSyncPayment, clearSyncFeedback };
}
