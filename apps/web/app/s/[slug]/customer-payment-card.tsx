'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { OrderRecord, PublicPaymentSettings } from '@snapprint/contracts';
import { resolveCustomerPaymentMethods } from '@snapprint/domain';
import { triggerOnlineCheckout } from './customer-payment-helpers';
import { customerPaymentStyles as styles } from './customer-payment-styles';
import { BanknoteIcon, CreditCardIcon, ZapIcon } from './storefront-icons';

interface CustomerPaymentCardProps {
  order: OrderRecord;
  slug: string;
  sessionToken?: string;
  payment?: PublicPaymentSettings;
  studioName?: string;
  initialPaymentMethod?: 'cash' | 'online';
  onPaymentSuccess: () => void;
}

const fallbackSettings = {
  enableCounterPayment: true,
  enableOnlinePayment: false,
  isRazorpayConfirmed: false,
};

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
  const inFlightRef = useRef(false);
  const autoTriggeredRef = useRef(false);

  const methods = resolveCustomerPaymentMethods(payment ?? fallbackSettings);
  const enableCounter = methods.includes('counter_cash');
  const enableOnline = methods.includes('razorpay');
  const paidAmount = order.paidAmountMinor ?? 0;
  const remainingMinor = Math.max(0, order.totalAmountMinor - paidAmount);
  const isPaid = order.paymentStatus === 'PAID';

  const handlePayOnline = useCallback(async () => {
    if (inFlightRef.current || isPaid || remainingMinor <= 0) return;
    inFlightRef.current = true;
    setLoading(true);
    setError(null);
    try {
      await triggerOnlineCheckout({
        slug,
        order,
        sessionToken,
        studioName,
        onSuccess: () => {
          inFlightRef.current = false;
          setLoading(false);
          onPaymentSuccess();
        },
        onDismiss: () => {
          inFlightRef.current = false;
          setLoading(false);
        },
        onError: (message) => {
          inFlightRef.current = false;
          setLoading(false);
          setError(message);
        },
      });
    } catch (err) {
      inFlightRef.current = false;
      setLoading(false);
      setError(err instanceof Error ? err.message : 'Online payment failed');
    }
  }, [isPaid, onPaymentSuccess, order, remainingMinor, sessionToken, slug, studioName]);

  useEffect(() => {
    if (initialPaymentMethod === 'online' && enableOnline && !isPaid && !autoTriggeredRef.current) {
      autoTriggeredRef.current = true;
      void handlePayOnline();
    }
  }, [enableOnline, handlePayOnline, initialPaymentMethod, isPaid]);

  if (isPaid) {
    return (
      <div style={styles.paidBox}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
          <span style={{ color: '#16a34a', display: 'inline-flex', flexShrink: 0 }}>
            <CreditCardIcon size={18} />
          </span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700, color: '#166534', fontSize: '13px', lineHeight: 1.25 }}>
              Payment Completed (PAID)
            </div>
            <div style={{ fontSize: '11.5px', color: '#15803d', lineHeight: 1.3 }}>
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
      {enableCounter ? (
        <div>
          <span style={styles.inlineIcon('#92400e')}>
            <BanknoteIcon size={15} />
          </span>
          <strong>Pay at Counter (Cash or UPI)</strong>: Show Order #{order.orderNumber} at the desk
          to pay via cash or counter UPI QR stand.
        </div>
      ) : (
        <div>
          <span style={styles.inlineIcon('#0369a1')}>
            <CreditCardIcon size={15} />
          </span>
          <strong>Pay Online Only</strong>: Complete online payment via Razorpay for Order #
          {order.orderNumber} to print your order.
        </div>
      )}
      {error && (
        <div role="alert" style={styles.error}>
          {error}
        </div>
      )}
      {enableOnline && remainingMinor > 0 && (
        <button
          type="button"
          onClick={handlePayOnline}
          disabled={loading}
          style={{
            ...styles.payBtn,
            cursor: loading ? 'not-allowed' : 'pointer',
            opacity: loading ? 0.7 : 1,
          }}
        >
          <ZapIcon size={14} />
          {loading ? 'Processing...' : 'Pay Online (UPI / Card)'}
        </button>
      )}
    </div>
  );
}
