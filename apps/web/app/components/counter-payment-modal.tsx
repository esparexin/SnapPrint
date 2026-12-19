'use client';

import React from 'react';
import { OrderRecord } from '@snapprint/contracts';
import { useCounterPayment } from '../hooks/use-counter-payment';
import { useOnlineStatus } from '../hooks/use-portal-pwa';
import { CounterPaymentBillCard } from './counter-payment-bill-card';
import {
  counterPaymentModalStyles as styles,
  getMethodBtnStyle as methodBtnStyle,
} from './counter-payment-modal-styles.js';
import { ModalSheetShell } from './modal-sheet-shell';

interface CounterPaymentModalProps {
  studioId: string;
  order: OrderRecord;
  onClose: () => void;
  onPaymentSuccess: (updatedOrder: OrderRecord) => void;
  onReconcileOrder?: (orderId: string) => Promise<OrderRecord | null>;
}

export function CounterPaymentModal(props: CounterPaymentModalProps) {
  const { onClose } = props;
  const p = useCounterPayment(props);
  const online = useOnlineStatus();
  const blocked = p.submitting || p.isCancelled || !online;

  return (
    <ModalSheetShell
      isOpen
      isNested
      maxWidth="440px"
      titleId="counter-payment-title"
      title="Collect Counter Payment"
      onClose={() => !p.submitting && onClose()}
      closeOnBackdropClick={!p.submitting}
      closeOnEscape={!p.submitting}
      enableSwipeDown={!p.submitting}
      contentStyle={{ padding: 0 }}
    >
      <div className="pb-safe" style={{ padding: '16px 20px' }}>
        <CounterPaymentBillCard order={p.liveOrder} formattedRemaining={p.formattedRemaining} />
        {p.isCancelled && (
          <div role="alert" style={styles.errorBox}>
            Cannot collect payment: this order has already been cancelled.
          </div>
        )}
        {!online && (
          <div role="alert" style={styles.errorBox}>
            You are offline. Reconnect to the internet before recording counter payments.
          </div>
        )}
        {p.error && (
          <div role="alert" style={styles.errorBox}>
            {p.error}
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void p.submitPayment();
          }}
          style={{ display: 'grid', gap: '16px' }}
        >
          <div>
            <span style={styles.label}>Select Payment Received</span>
            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
              <label htmlFor="method-cash" style={methodBtnStyle(p.method === 'counter_cash')}>
                <input
                  id="method-cash"
                  type="radio"
                  name="method"
                  value="counter_cash"
                  checked={p.method === 'counter_cash'}
                  disabled={p.submitting}
                  onChange={() => p.setMethod('counter_cash')}
                  style={{ display: 'none' }}
                />
                Cash
              </label>
              <label htmlFor="method-upi" style={methodBtnStyle(p.method === 'counter_upi')}>
                <input
                  id="method-upi"
                  type="radio"
                  name="method"
                  value="counter_upi"
                  checked={p.method === 'counter_upi'}
                  disabled={p.submitting}
                  onChange={() => p.setMethod('counter_upi')}
                  style={{ display: 'none' }}
                />
                Shop UPI QR
              </label>
            </div>
          </div>
          <div className="portal-payment-actions">
            <button
              type="button"
              onClick={onClose}
              disabled={p.submitting}
              style={styles.btnCancel}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={blocked}
              style={{
                ...styles.btnConfirm,
                opacity: blocked ? 0.7 : 1,
                cursor: blocked ? 'not-allowed' : 'pointer',
              }}
            >
              {p.submitting
                ? 'Confirming...'
                : `Confirm ₹${p.formattedRemaining} ${p.method === 'counter_cash' ? 'Cash' : 'UPI'} Received`}
            </button>
          </div>
        </form>
      </div>
    </ModalSheetShell>
  );
}
