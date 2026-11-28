'use client';

import React, { useEffect, useState } from 'react';
import { OrderRecord, PublicPaymentSettings } from '@snapprint/contracts';
import { resolveCustomerPaymentMethods } from '@snapprint/domain';
import { triggerOnlineCheckout } from './customer-payment-helpers';
import { customerPaymentStyles as styles } from './customer-payment-styles';

interface CustomerPaymentCardProps {
  order: OrderRecord;
  slug: string;
  sessionToken?: string;
  payment?: PublicPaymentSettings;
  studioName?: string;
  initialPaymentMethod?: 'cash' | 'online';
  onPaymentSuccess: () => void;
}

export function CustomerPaymentCard({
  order,
  slug,
  sessionToken,
  payment,
  studioName,
  initialPaymentMethod,
  onPaymentSuccess,
}: CustomerPaymentCardProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fallbackSettings = {
    enableCounterPayment: true,
    enableOnlinePayment: false,
    isRazorpayConfirmed: false,
  };
  const methods = resolveCustomerPaymentMethods(payment ?? fallbackSettings);
  const enableOnline = methods.includes('razorpay');
  const paidAmount = order.paidAmountMinor ?? 0;
  const remainingMinor = Math.max(0, order.totalAmountMinor - paidAmount);
  const isPaid = order.paymentStatus === 'PAID';

  useEffect(() => {
    if (initialPaymentMethod === 'online' && enableOnline && !isPaid) {
      handlePayOnline();
    }
  }, []);

  async function handlePayOnline() {
    setLoading(true);
    setError(null);
    try {
      await triggerOnlineCheckout({
        slug,
        order,
        sessionToken,
        studioName,
        onSuccess: onPaymentSuccess,
        onDismiss: () => setLoading(false),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Online payment failed');
    } finally {
      setLoading(false);
    }
  }

  if (isPaid) {
    return (
      <div style={styles.paidBox}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '20px' }}>💳</span>
          <div>
            <div style={{ fontWeight: 800, color: '#166534', fontSize: '14px' }}>
              Payment Completed (PAID)
            </div>
            <div style={{ fontSize: '12px', color: '#15803d' }}>
              Full amount of ₹{(paidAmount / 100).toFixed(2)} received
            </div>
          </div>
        </div>
        <span style={styles.paidBadge}>PAID</span>
      </div>
    );
  }

  return (
    <div style={styles.card}>
      <div style={styles.counterAlert}>
        💵 <strong>Pay at Counter (Cash or UPI)</strong>: Show Order #{order.orderNumber} at the
        desk to pay via cash or counter UPI QR stand.
      </div>
      {error && <div style={styles.error}>{error}</div>}
      {enableOnline && remainingMinor > 0 && (
        <div style={{ marginTop: '12px' }}>
          <button
            type="button"
            onClick={handlePayOnline}
            disabled={loading}
            style={{
              ...styles.payBtn,
              width: '100%',
              cursor: loading ? 'not-allowed' : 'pointer',
            }}
          >
            {loading ? 'Processing...' : '⚡ Pay Online on Phone (Instant Auto-Verify)'}
          </button>
        </div>
      )}
    </div>
  );
}
