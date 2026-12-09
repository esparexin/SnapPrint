import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { OrderRecord, QuoteItemBreakdown } from '@snapprint/contracts';
import { OrderDocumentPreviewModal } from '../app/components/order-document-preview-modal.js';
import { OrderFulfillmentList } from '../app/components/order-fulfillment-list.js';
import { OrderQueueActions } from '../app/components/order-queue-actions.js';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

describe('Order Queue UI States & Feedback', () => {
  const dummyOrder: OrderRecord = {
    orderId: 'ord_test_queue_1',
    orderNumber: 'DSP-1001',
    studioId: 'std_test_1',
    sessionId: 'sess_1',
    idempotencyKey: 'idem_1',
    items: [],
    totalSheets: 2,
    totalAmountMinor: 400,
    paidAmountMinor: 400,
    currency: 'INR',
    status: 'submitted',
    paymentStatus: 'PAID',
    events: [],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };

  it('renders visible error alert banner with role="alert" and dismiss button', () => {
    const html = renderToStaticMarkup(
      React.createElement(OrderFulfillmentList, {
        orders: [dummyOrder],
        loading: false,
        error: '⚠️ Payment Required: Collect payment before printing this order.',
        updatingId: null,
        onStatusChange: vi.fn(),
        onRecordPayment: vi.fn(),
        onRequestHandover: vi.fn(),
        onPreviewItem: vi.fn(),
        onDeleteDocument: vi.fn(),
        onDismissError: vi.fn(),
      })
    );

    expect(html).toContain('role="alert"');
    expect(html).toContain('⚠️ Payment Required: Collect payment before printing this order.');
    expect(html).toContain('aria-label="Dismiss error"');
  });

  it('renders visible success feedback banner with role="status" and dismiss button', () => {
    const html = renderToStaticMarkup(
      React.createElement(OrderFulfillmentList, {
        orders: [dummyOrder],
        loading: false,
        error: null,
        successMessage: 'Order #DSP-1001 printing started & dispatched to printer spooler.',
        updatingId: null,
        onStatusChange: vi.fn(),
        onRecordPayment: vi.fn(),
        onRequestHandover: vi.fn(),
        onPreviewItem: vi.fn(),
        onDeleteDocument: vi.fn(),
        onDismissSuccess: vi.fn(),
      })
    );

    expect(html).toContain('role="status"');
    expect(html).toContain('Order #DSP-1001 printing started');
    expect(html).toContain('dispatched to printer spooler.');
    expect(html).toContain('aria-label="Dismiss message"');
  });

  it('renders disabled "Dispatching..." loading state during active status update on PAID submitted order', () => {
    const html = renderToStaticMarkup(
      React.createElement(OrderQueueActions, {
        order: dummyOrder,
        updating: true,
        onStatusChange: vi.fn(),
      })
    );

    expect(html).toContain('Dispatching...');
    expect(html).toContain('disabled=""');
    expect(html).toContain('not-allowed');
  });

  it('renders enabled "Print Now" button for PAID submitted order without Start Printing or Verify Pay', () => {
    const html = renderToStaticMarkup(
      React.createElement(OrderQueueActions, {
        order: dummyOrder,
        updating: false,
        onStatusChange: vi.fn(),
      })
    );

    expect(html).toContain('Print Now');
    expect(html).not.toContain('Start Printing');
    expect(html).not.toContain('Verify Pay');
    expect(html).not.toContain('disabled=""');
    expect(html).not.toContain('Dispatching...');
  });

  it('renders "Print Now" button for active unpaid submitted order without Start Printing or Verify Pay', () => {
    const html = renderToStaticMarkup(
      React.createElement(OrderQueueActions, {
        order: { ...dummyOrder, status: 'submitted', paymentStatus: 'UNPAID', paidAmountMinor: 0 },
        updating: false,
        onStatusChange: vi.fn(),
        onCollectPayment: vi.fn(),
      })
    );

    expect(html).toContain('Print Now');
    expect(html).not.toContain('Start Printing');
    expect(html).not.toContain('Verify Pay');
  });

  it('does NOT render "Collect Payment" or "Print Now" for cancelled order even if unpaid', () => {
    const html = renderToStaticMarkup(
      React.createElement(OrderQueueActions, {
        order: { ...dummyOrder, status: 'cancelled', paymentStatus: 'UNPAID', paidAmountMinor: 0 },
        updating: false,
        onStatusChange: vi.fn(),
        onCollectPayment: vi.fn(),
      })
    );

    expect(html).not.toContain('Collect Payment');
    expect(html).not.toContain('Print Now');
    expect(html).not.toContain('Record Payment');
  });

  it('does NOT render "Collect Payment" or "Print Now" for PAID processing order', () => {
    const paidProcessingOrder: OrderRecord = {
      ...dummyOrder,
      status: 'processing',
      paymentStatus: 'PAID',
      paidAmountMinor: 400,
    };
    const html = renderToStaticMarkup(
      React.createElement(OrderQueueActions, {
        order: paidProcessingOrder,
        updating: false,
        onStatusChange: vi.fn(),
        onCollectPayment: vi.fn(),
      })
    );

    expect(html).not.toContain('Collect Payment');
    expect(html).not.toContain('Print Now');
    expect(html).not.toContain('Verify Pay');
  });

  const sampleItem: QuoteItemBreakdown = {
    assetId: 'asset_doc_1',
    filename: 'test.pdf',
    paperSize: 'A4',
    colorMode: 'black_and_white',
    sides: 'single_sided',
    orientation: 'portrait',
    scaling: 'fit_to_page',
    pageSelection: 'all',
    documentPageCount: 1,
    selectedPagesCount: 1,
    sheetsCount: 1,
    copies: 1,
    unitPriceMinor: 200,
    subtotalMinor: 200,
  };

  it('renders disabled (inactive) preview item in Actions menu when order is cancelled', () => {
    const cancelledOrder: OrderRecord = { ...dummyOrder, status: 'cancelled', items: [sampleItem] };
    const html = renderToStaticMarkup(
      React.createElement(OrderQueueActions, {
        order: cancelledOrder,
        updating: false,
        onStatusChange: vi.fn(),
        onPreviewItem: vi.fn(),
      })
    );
    expect(html).toContain('disabled=""');
    expect(html).toContain('not-allowed');
    expect(html).toContain('Preview');
    expect(html).toContain('<svg');
  });

  it('renders disabled (inactive) deleted preview item in Actions menu when document is deleted', () => {
    const html = renderToStaticMarkup(
      React.createElement(OrderQueueActions, {
        order: { ...dummyOrder, items: [{ ...sampleItem, isDeleted: true }] },
        updating: false,
        onStatusChange: vi.fn(),
        onPreviewItem: vi.fn(),
      })
    );
    expect(html).toContain('disabled=""');
    expect(html).toContain('not-allowed');
    expect(html).toContain('Deleted');
    expect(html).toContain('<svg');
  });

  it('renders active enabled preview item and purge option in Actions menu when completed', () => {
    const html = renderToStaticMarkup(
      React.createElement(OrderQueueActions, {
        order: { ...dummyOrder, status: 'completed', items: [sampleItem] },
        updating: false,
        onStatusChange: vi.fn(),
        onPreviewItem: vi.fn(),
        onDeleteDocument: vi.fn(),
      })
    );
    expect(html).not.toContain('disabled=""');
    expect(html).toContain('Preview');
    expect(html).toContain('Delete Now');
    expect(html).toContain('<svg');
  });

  it('renders "Preview Unavailable" feedback and hides full page link in modal when order is cancelled', () => {
    const html = renderToStaticMarkup(
      React.createElement(OrderDocumentPreviewModal, {
        studioId: 'std_test_1',
        order: { ...dummyOrder, status: 'cancelled' },
        item: sampleItem,
        onClose: vi.fn(),
        onDeleteDocument: vi.fn(),
      })
    );
    expect(html).toContain('Preview Unavailable');
    expect(html).toContain('Document preview is unavailable because order');
    expect(html).not.toContain('Open Full Page');
  });

  it('renders 3-dots more options menu button in OrderQueueActions', () => {
    const html = renderToStaticMarkup(
      React.createElement(OrderQueueActions, {
        order: { ...dummyOrder, status: 'processing' },
        updating: false,
        onStatusChange: vi.fn(),
      })
    );
    expect(html).toContain('aria-label="More options"');
    expect(html).toContain('title="More options"');
  });
});
