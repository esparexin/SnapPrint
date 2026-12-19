import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { OrderRecord } from '@snapprint/contracts';
import { OrderFulfillmentHeader } from '../app/components/order-fulfillment-header.js';
import { OrderFulfillmentList } from '../app/components/order-fulfillment-list.js';
import { OrderQueueActions } from '../app/components/order-queue-actions.js';
import { OrderQueueDocumentRow } from '../app/components/order-queue-document-row.js';
import { OrderQueuePagination } from '../app/components/order-queue-pagination.js';
import { portalStyles } from '../app/components/operator-portal-styles.js';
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
    expect(html).toContain('vertical-align:top');
    expect(html).toContain('flex-wrap:wrap');
    expect(html).toContain('font-variant-numeric:tabular-nums');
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
    expect(html).toContain('Print Now');
    expect(html).not.toContain('Start Printing');
    expect(html).not.toContain('Verify Pay');
  });

  it('consolidates preview into Actions 3-dots menu and enables horizontal scroll for narrow viewports', () => {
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

    expect(html).not.toContain('aria-label="Options for IMG_3836.jpeg"');
    expect(html).toContain('overflow-x:auto');
    expect(html).toContain('class="order-queue-scroll"');
    expect(html).not.toContain('overflow-y:auto');
    expect(html).toContain('class="order-queue-table"');
    expect(portalStyles.wrapper.maxWidth).toBe('1280px');
    expect(html).toContain('aria-label="More options"');
    expect(html).toContain('role="menu"');
    expect(html).toContain('role="menuitem"');
    expect(html).toContain('Preview');
    expect(html).toContain('Cancel Order');
  });

  it('renders document row cleanly without duplicate 3-dots or redundant single-item price and labels multi-file options', () => {
    const rowHtml = renderToStaticMarkup(
      React.createElement(OrderQueueDocumentRow, {
        order: sampleOrder,
        item: sampleOrder.items[0],
        onPreview: vi.fn(),
      })
    );
    expect(rowHtml).toContain('IMG_3836.jpeg');
    expect(rowHtml).not.toContain('₹3.00');
    expect(rowHtml).not.toContain('role="menu"');

    const multiOrder: OrderRecord = {
      ...sampleOrder,
      status: 'completed',
      items: [
        sampleOrder.items[0],
        { ...sampleOrder.items[0], assetId: 'asset_2', filename: 'notes.pdf', subtotalMinor: 100 },
      ],
    };
    const multiRowHtml = renderToStaticMarkup(
      React.createElement(OrderQueueDocumentRow, {
        order: multiOrder,
        item: multiOrder.items[1],
        onPreview: vi.fn(),
      })
    );
    expect(multiRowHtml).toContain('₹1.00');

    const multiHtml = renderToStaticMarkup(
      React.createElement(OrderQueueActions, {
        order: multiOrder,
        updating: false,
        onStatusChange: vi.fn(),
        onPreviewItem: vi.fn(),
        onDeleteDocument: vi.fn(),
      })
    );
    expect(multiHtml).toContain('Preview: IMG_3836.jpeg');
    expect(multiHtml).toContain('Preview: notes.pdf');
    expect(multiHtml).toContain('Delete: IMG_3836.jpeg');
    expect(multiHtml).toContain('Delete: notes.pdf');
  });

  it('renders Orders as fulfillment queue heading instead of Xerox & Print Fulfillment Queue', () => {
    const html = renderToStaticMarkup(
      React.createElement(OrderFulfillmentHeader, {
        studioName: 'Vikram Mobiles',
        orderCount: 9,
        loading: false,
        onSelectTab: vi.fn(),
        onToggleSound: vi.fn(),
        onRefresh: vi.fn(),
      })
    );
    expect(html).toContain('Orders');
    expect(html).not.toContain('Xerox &amp; Print Fulfillment Queue');
    expect(html).toContain('flex-wrap:wrap');
    expect(html).not.toContain('portal-chip-strip');
    const css = fs.readFileSync(path.resolve(process.cwd(), 'apps/web/app/globals.css'), 'utf8');
    expect(css).toContain('.order-queue-table tbody td:first-child');
    expect(css).toContain('.order-queue-table tbody td:last-child');
  });

  it('renders Previous / Next pagination controls and page boundaries accurately', () => {
    const p1Html = renderToStaticMarkup(
      React.createElement(OrderQueuePagination, {
        page: 1,
        pageSize: 20,
        totalCount: 45,
        onPageChange: vi.fn(),
      })
    );
    expect(p1Html).toContain('Showing 1–20 of 45 orders');
    expect(p1Html).toContain('Page 1 of 3');
    expect(p1Html).toContain('Previous');
    expect(p1Html).toContain('Next');

    const p2Html = renderToStaticMarkup(
      React.createElement(OrderQueuePagination, {
        page: 2,
        pageSize: 20,
        totalCount: 45,
        onPageChange: vi.fn(),
      })
    );
    expect(p2Html).toContain('Showing 21–40 of 45 orders');
    expect(p2Html).toContain('Page 2 of 3');
    expect(p2Html).not.toContain('disabled=""');
  });
});
