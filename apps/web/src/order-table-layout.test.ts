import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { OrderRecord } from '@snapprint/contracts';
import { OrderFulfillmentList } from '../app/components/order-fulfillment-list.js';
import { OrderQueueActions } from '../app/components/order-queue-actions.js';
import { formatOrderDateTime } from '../app/components/order-queue-styles.js';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

describe('Order Queue Table Layout & Date Formatting', () => {
  const sampleOrder: OrderRecord = {
    orderId: 'ord_table_test_1',
    orderNumber: 'ORD-AE8BA4',
    studioId: 'std_test_1',
    sessionId: 'sess_1',
    idempotencyKey: 'idem_1',
    customerName: 'Kalyan',
    customerPhone: '9876543210',
    totalSheets: 3,
    totalAmountMinor: 300,
    paidAmountMinor: 0,
    currency: 'INR',
    status: 'submitted',
    paymentStatus: 'UNPAID',
    events: [],
    createdAt: '2026-11-30T16:35:04.000Z',
    updatedAt: '2026-11-30T16:35:04.000Z',
    items: [
      {
        assetId: 'asset_1',
        filename: 'IMG_3836.jpeg',
        paperSize: 'a4',
        colorMode: 'black_and_white',
        sides: 'single_sided',
        orientation: 'portrait',
        scaling: 'fit_to_page',
        pageSelection: 'all',
        documentPageCount: 3,
        selectedPagesCount: 3,
        sheetsCount: 3,
        copies: 1,
        unitPriceMinor: 100,
        subtotalMinor: 300,
      },
    ],
  };

  it('formatOrderDateTime outputs deterministic day, month, year, hours, and minutes', () => {
    const formatted = formatOrderDateTime('2026-11-30T16:35:04.000Z');
    expect(formatted).toContain('Nov 2026');
    expect(formatted).toMatch(/\d{1,2}:\d{2}\s*(am|pm)/i);
  });

  it('formatOrderDateTime handles invalid dates without crashing', () => {
    expect(formatOrderDateTime('invalid-date-string')).toBe('invalid-date-string');
  });

  it('renders table columns with Order & Date, Documents & Specs, Sheets & Total, Status, and Actions', () => {
    const html = renderToStaticMarkup(
      React.createElement(OrderFulfillmentList, {
        orders: [sampleOrder],
        loading: false,
        error: null,
        updatingId: null,
        onStatusChange: vi.fn(),
        onRequestHandover: vi.fn(),
        onPreviewItem: vi.fn(),
        onDeleteDocument: vi.fn(),
      })
    );

    expect(html).toContain('<table');
    expect(html).toContain('Order &amp; Date');
    expect(html).toContain('Documents &amp; Specs');
    expect(html).toContain('Sheets &amp; Total');
    expect(html).toContain('Status');
    expect(html).toContain('Actions');
  });

  it('renders order submission date and time alongside order number', () => {
    const html = renderToStaticMarkup(
      React.createElement(OrderFulfillmentList, {
        orders: [sampleOrder],
        loading: false,
        error: null,
        updatingId: null,
        onStatusChange: vi.fn(),
        onRequestHandover: vi.fn(),
        onPreviewItem: vi.fn(),
        onDeleteDocument: vi.fn(),
      })
    );

    expect(html).toContain('ORD-AE8BA4');
    expect(html).toContain('Nov 2026');
    expect(html).toContain('Kalyan');
    expect(html).toContain('9876543210');
    expect(html).toContain('IMG_3836.jpeg');
    expect(html).toContain('₹3.00');
    expect(html).toContain('3 sheets');
  });

  it('renders compact 32px action buttons without oversize height', () => {
    const html = renderToStaticMarkup(
      React.createElement(OrderQueueActions, {
        order: sampleOrder,
        updating: false,
        onStatusChange: vi.fn(),
        onCollectPayment: vi.fn(),
      })
    );

    expect(html).toContain('min-height:32px');
    expect(html).toContain('Start Printing');
    expect(html).toContain('Collect Payment');
  });
});
