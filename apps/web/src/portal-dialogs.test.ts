import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { OrderRecord } from '@snapprint/contracts';
import { CounterPaymentBillCard } from '../app/components/counter-payment-bill-card.js';
import {
  counterPaymentModalStyles,
  getMethodBtnStyle,
} from '../app/components/counter-payment-modal-styles.js';
import { PrinterRowStatusControls } from '../app/components/printer-row-status-controls.js';
import { shouldReconcilePaymentError } from '../app/hooks/use-counter-payment.js';
import { PaymentApiError } from './payment-client.js';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

const sampleOrder: OrderRecord = {
  orderId: 'ord_phase2_test_01',
  orderNumber: 'ORD-P201',
  studioId: 'std_1',
  sessionId: 'sess_1',
  idempotencyKey: 'idem_1',
  customerName: 'Asha',
  totalSheets: 4,
  totalAmountMinor: 1200,
  paidAmountMinor: 0,
  currency: 'INR',
  status: 'submitted',
  paymentStatus: 'UNPAID',
  events: [],
  createdAt: '2026-12-19T00:00:00.000Z',
  updatedAt: '2026-12-19T00:00:00.000Z',
  items: [
    {
      assetId: 'asset_1',
      filename: 'document.pdf',
      paperSize: 'a4',
      colorMode: 'black_and_white',
      sides: 'single_sided',
      orientation: 'portrait',
      scaling: 'fit_to_page',
      pageSelection: 'all',
      documentPageCount: 4,
      selectedPagesCount: 4,
      sheetsCount: 4,
      copies: 1,
      unitPriceMinor: 300,
      subtotalMinor: 1200,
    },
  ],
};

describe('Phase 2 Centralized Dialogs & Counter Payment UI', () => {
  it('consolidates CounterPaymentModal, OrderHandoverConfirmModal, and AgentPairingModal onto ModalSheetShell', () => {
    const readComp = (name: string) =>
      fs.readFileSync(path.resolve(__dirname, '../app/components', name), 'utf8');

    for (const file of [
      'counter-payment-modal.tsx',
      'order-handover-confirm-modal.tsx',
      'agent-pairing-modal.tsx',
      'order-document-preview-modal.tsx',
      'studio-qr-modal.tsx',
    ]) {
      const src = readComp(file);
      expect(src).toContain('ModalSheetShell');
      expect(src).not.toContain('dialog-overlay');
    }
    expect(readComp('modal-sheet-shell.tsx')).toContain('useMobileKeyboard');
    expect(readComp('modal-sheet-shell.tsx')).toContain('data-keyboard-open');
  });

  it('identifies ambiguous and already-paid payment errors for authoritative reconciliation', () => {
    expect(
      shouldReconcilePaymentError(new PaymentApiError('Network error', 0, 'NETWORK_ERROR'))
    ).toBe(true);
    expect(shouldReconcilePaymentError(new PaymentApiError('Server error', 503))).toBe(true);
    expect(
      shouldReconcilePaymentError(new PaymentApiError('In progress', 409, 'PAYMENT_IN_PROGRESS'))
    ).toBe(true);
    expect(
      shouldReconcilePaymentError(
        new PaymentApiError('Already paid', 400, 'ORDER_ALREADY_FULLY_PAID')
      )
    ).toBe(true);
    expect(
      shouldReconcilePaymentError(new PaymentApiError('Bad request', 400, 'VALIDATION_ERROR'))
    ).toBe(false);
    expect(shouldReconcilePaymentError(new Error('Unknown'))).toBe(false);
  });

  it('enforces 44px touch targets and clean English labels on counter payment styles & bill card', () => {
    expect(counterPaymentModalStyles.btnCancel.minHeight).toBe('44px');
    expect(counterPaymentModalStyles.btnConfirm.minHeight).toBe('44px');
    expect(getMethodBtnStyle(true).minHeight).toBe('44px');
    expect(getMethodBtnStyle(false).minHeight).toBe('44px');

    const billHtml = renderToStaticMarkup(
      React.createElement(CounterPaymentBillCard, {
        order: sampleOrder,
        formattedRemaining: '12.00',
      })
    );
    expect(billHtml).toContain('₹12.00');
    expect(billHtml).toContain('ORD-P201');
    expect(billHtml).not.toContain('నగదు');
  });

  it('uses ConfirmModal instead of native window.confirm in PrinterRowStatusControls', () => {
    const html = renderToStaticMarkup(
      React.createElement(PrinterRowStatusControls, {
        printer: {
          id: 'prt_1',
          studioId: 'std_1',
          name: 'Canon G2010',
          driverName: 'Canon Driver',
          role: 'primary',
          printMode: 'bw_only',
          isColorSupported: false,
          supportedPaperSizes: ['a4'],
          duplexSupport: 'unsupported',
          supportedDuplexSizes: [],
          capabilityProvenance: 'driver_query',
          status: 'offline',
          isDefaultOsPrinter: true,
          isEnabled: true,
          lastSeenAt: '2026-12-19T00:00:00.000Z',
        },
        isOnline: false,
        isUpdating: false,
        onDeletePrinter: vi.fn(),
      })
    );
    expect(html).toContain('Remove');
  });
});
