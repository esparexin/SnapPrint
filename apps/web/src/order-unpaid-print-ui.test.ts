import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { OrderRecord } from '@snapprint/contracts';
import { ConfirmModal } from '../app/components/confirm-modal.js';
import { OrderQueueActions } from '../app/components/order-queue-actions.js';
import { OrderUnpaidPrintModal } from '../app/components/order-unpaid-print-modal.js';
import { resolveStatusFeedback } from '../app/hooks/operator-queue-feedback.js';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

describe('Unpaid Print Confirmation Modal & Feedback', () => {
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

  it('renders unpaid print confirmation modal with balance and Yes/No actions', () => {
    const vnode = OrderUnpaidPrintModal({
      order: baseOrder,
      onConfirm: vi.fn(),
      onClose: vi.fn(),
    });
    expect(vnode.props.title).toBe('Order Not Paid — Print Anyway?');
    const html = renderToStaticMarkup(
      React.createElement(ConfirmModal, { ...vnode.props, inShell: true })
    );
    expect(html).toContain('DSP-1002');
    expect(html).toContain('PARTIALLY PAID');
    expect(html).toContain('2.50');
    expect(html).toContain('Yes, Print Anyway');
    expect(html).toContain('No, Cancel');
  });

  it('reports unpaid override dispatch message in resolveStatusFeedback', () => {
    const res = resolveStatusFeedback(
      {
        ...baseOrder,
        status: 'processing',
        paymentStatus: 'UNPAID',
        paidAmountMinor: 0,
        events: [
          {
            eventId: 'evt_1',
            fromStatus: 'submitted',
            toStatus: 'processing',
            timestamp: '2026-01-01T00:00:00.000Z',
            action: 'unpaid_print_override',
          },
        ],
      },
      'processing'
    );
    expect(res.success).toContain('unpaid override');
    expect(res.success).toContain('queued for spooler');
  });

  it('disables Start Printing for studio_staff on UNPAID order under payment_required, allows studio_owner & pay_at_counter', () => {
    const unpaidOrder: OrderRecord = { ...baseOrder, paymentStatus: 'UNPAID', paidAmountMinor: 0 };

    const staffBlockedHtml = renderToStaticMarkup(
      React.createElement(OrderQueueActions, {
        order: unpaidOrder,
        updating: false,
        operatorRole: 'studio_staff',
        paymentPolicy: 'payment_required',
        onStatusChange: vi.fn(),
      })
    );
    expect(staffBlockedHtml).toContain('disabled=""');
    expect(staffBlockedHtml).toContain('owner override required');

    const ownerAllowedHtml = renderToStaticMarkup(
      React.createElement(OrderQueueActions, {
        order: unpaidOrder,
        updating: false,
        operatorRole: 'studio_owner',
        paymentPolicy: 'payment_required',
        onStatusChange: vi.fn(),
      })
    );
    expect(ownerAllowedHtml).toContain('Start Printing');
    expect(ownerAllowedHtml).not.toContain('disabled=""');

    const staffCounterHtml = renderToStaticMarkup(
      React.createElement(OrderQueueActions, {
        order: unpaidOrder,
        updating: false,
        operatorRole: 'studio_staff',
        paymentPolicy: 'pay_at_counter',
        onStatusChange: vi.fn(),
      })
    );
    expect(staffCounterHtml).not.toContain('disabled=""');
  });
});
