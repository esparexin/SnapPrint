import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { OrderRecord } from '@snapprint/contracts';
import { OrderQueueActions } from '../app/components/order-queue-actions.js';
import {
  resolveStatusFeedback,
  resolveStatusUpdateError,
} from '../app/hooks/operator-queue-feedback.js';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

describe('Strict Payment-Before-Print Queue Actions & Feedback', () => {
  const baseOrder: OrderRecord = {
    orderId: 'ord_test_unpaid_1',
    orderNumber: 'DSP-1002',
    studioId: 'std_test_1',
    sessionId: 'sess_1',
    idempotencyKey: 'idem_2',
    items: [],
    totalSheets: 2,
    totalAmountMinor: 400,
    paidAmountMinor: 150,
    currency: 'INR',
    status: 'submitted',
    paymentStatus: 'PARTIALLY_PAID',
    events: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  it('never renders Start Printing or Verify Pay for unpaid/partially-paid orders and shows Print Now for payment confirmation', () => {
    const unpaidOrder: OrderRecord = { ...baseOrder, paymentStatus: 'UNPAID', paidAmountMinor: 0 };

    const unpaidHtml = renderToStaticMarkup(
      React.createElement(OrderQueueActions, {
        order: unpaidOrder,
        updating: false,
        onStatusChange: vi.fn(),
        onCollectPayment: vi.fn(),
      })
    );
    expect(unpaidHtml).toContain('Print Now');
    expect(unpaidHtml).not.toContain('Start Printing');
    expect(unpaidHtml).not.toContain('Verify Pay');
    expect(unpaidHtml).not.toContain('disabled=""');

    const partialHtml = renderToStaticMarkup(
      React.createElement(OrderQueueActions, {
        order: baseOrder,
        updating: false,
        onStatusChange: vi.fn(),
        onCollectPayment: vi.fn(),
      })
    );
    expect(partialHtml).toContain('Print Now');
    expect(partialHtml).not.toContain('Start Printing');
    expect(partialHtml).not.toContain('Verify Pay');

    const procUnpaidHtml = renderToStaticMarkup(
      React.createElement(OrderQueueActions, {
        order: { ...baseOrder, status: 'processing', paymentStatus: 'UNPAID', paidAmountMinor: 0 },
        updating: false,
        onStatusChange: vi.fn(),
        onCollectPayment: vi.fn(),
      })
    );
    expect(procUnpaidHtml).toContain('Collect Payment');
    expect(procUnpaidHtml).not.toContain('Print Now');
    expect(procUnpaidHtml).not.toContain('Retry Print');

    const readyUnpaidHtml = renderToStaticMarkup(
      React.createElement(OrderQueueActions, {
        order: { ...baseOrder, status: 'ready', paymentStatus: 'UNPAID', paidAmountMinor: 0 },
        updating: false,
        onStatusChange: vi.fn(),
        onCollectPayment: vi.fn(),
      })
    );
    expect(readyUnpaidHtml).toContain('Collect Payment');
    expect(readyUnpaidHtml).toContain('Complete Order');
    expect(readyUnpaidHtml).not.toContain('Print Now');
  });

  it('reports paid dispatch feedback and PAYMENT_REQUIRED_BEFORE_PRINT errors clearly', () => {
    const paidRes = resolveStatusFeedback(
      {
        ...baseOrder,
        status: 'processing',
        paymentStatus: 'PAID',
        paidAmountMinor: 400,
      },
      'processing'
    );
    expect(paidRes.success).toContain('printing started');
    expect(paidRes.success).toContain('queued for spooler');

    expect(resolveStatusUpdateError(new Error('PAYMENT_REQUIRED_BEFORE_PRINT'))).toContain(
      'Payment Required'
    );
  });
});
