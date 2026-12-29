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
import { FormAlert } from './form';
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
      bodyStyle={{ padding: '16px 20px' }}
      footer={
        <div className="portal-payment-actions" style={{ marginTop: 0 }}>
          <button type="button" onClick={onClose} disabled={p.submitting} style={styles.btnCancel}>
            Cancel
          </button>
          <button
            type="submit"
            form="counter-payment-form"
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
      }
    >
      <CounterPaymentBillCard order={p.liveOrder} formattedRemaining={p.formattedRemaining} />
      <FormAlert
        variant="error"
        message={
          p.isCancelled ? 'Cannot collect payment: this order has already been cancelled.' : null
        }
        style={{ marginBottom: '12px' }}
      />
      <FormAlert
        variant="warning"
        message={
          !online
            ? 'You are offline. Reconnect to the internet before recording counter payments.'
            : null
        }
        style={{ marginBottom: '12px' }}
      />
      <FormAlert variant="error" message={p.error} style={{ marginBottom: '12px' }} />
      <form
        id="counter-payment-form"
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
                className="sr-only"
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
                className="sr-only"
              />
              Shop UPI QR
            </label>
          </div>
        </div>
      </form>
    </ModalSheetShell>
  );
}
