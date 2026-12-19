'use client';

import React, { useState } from 'react';
import { OrderRecord } from '@snapprint/contracts';
import { ModalSheetShell } from './modal-sheet-shell';
import { OrderHandoverChecklist } from './order-handover-checklist';

interface OrderHandoverConfirmModalProps {
  order: OrderRecord;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}

export function OrderHandoverConfirmModal({
  order,
  onClose,
  onConfirm,
}: OrderHandoverConfirmModalProps) {
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    if (!confirmed || submitting) return;
    setSubmitting(true);
    try {
      await onConfirm();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ModalSheetShell
      isOpen
      isNested
      maxWidth="560px"
      titleId="handover-modal-title"
      title={`Customer Handover · Order ${order.orderNumber}`}
      onClose={() => !submitting && onClose()}
      closeOnBackdropClick={!submitting}
      closeOnEscape={!submitting}
      enableSwipeDown={!submitting}
      contentStyle={{ padding: 0 }}
    >
      <div className="pb-safe" style={{ padding: '16px 20px' }}>
        <div style={{ fontSize: '13px', color: '#475569', marginBottom: '10px' }}>
          Verify physical print output matches all job requirements before releasing to customer.
        </div>
        <OrderHandoverChecklist items={order.items} />
        <label
          htmlFor="handover-verify-checkbox"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '12px 0',
            cursor: 'pointer',
          }}
        >
          <input
            id="handover-verify-checkbox"
            type="checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
            style={{ width: '20px', height: '20px', minWidth: '20px' }}
          />
          <span style={{ fontSize: '13px', fontWeight: 600, color: '#0f172a', lineHeight: 1.4 }}>
            I have verified that all physical printed pages match this order and confirmed handover
            to customer.
          </span>
        </label>
        <div className="portal-payment-actions">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            style={{
              minHeight: '44px',
              padding: '10px 16px',
              backgroundColor: '#fff',
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              fontSize: '13px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!confirmed || submitting}
            style={{
              minHeight: '44px',
              padding: '10px 18px',
              backgroundColor: confirmed && !submitting ? '#15803d' : '#94a3b8',
              color: '#fff',
              border: 'none',
              borderRadius: '8px',
              fontSize: '13px',
              fontWeight: 700,
              cursor: confirmed && !submitting ? 'pointer' : 'not-allowed',
            }}
          >
            {submitting ? 'Confirming...' : 'Confirm Handover & Complete'}
          </button>
        </div>
      </div>
    </ModalSheetShell>
  );
}
