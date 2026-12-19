import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { OrderFulfillmentView } from '../app/components/order-fulfillment-view.js';
import { OrderQueueFilterBar } from '../app/components/order-queue-filter-bar.js';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

describe('OrderQueueFilterBar', () => {
  it('renders renamed order status filter tabs in sequence with All Orders last', () => {
    const html = renderToStaticMarkup(
      React.createElement(OrderQueueFilterBar, {
        statusFilter: 'all',
        onSelectStatus: vi.fn(),
      })
    );

    const labels = ['Active', 'Printing', 'Printed Files', 'Delivered', 'Cancelled', 'All Orders'];
    let prevIndex = -1;
    for (const label of labels) {
      const idx = html.indexOf(label);
      expect(idx).toBeGreaterThan(prevIndex);
      prevIndex = idx;
    }
    expect(html).not.toContain('Submitted');
    expect(html).not.toContain('Processing');
    expect(html).not.toContain('>Ready<');
    expect(html).not.toContain('Completed');
    expect(html).toContain('portal-chip-strip');
    expect(html).toContain('portal-chip-btn');
  });

  it('highlights the currently selected status tab', () => {
    const html = renderToStaticMarkup(
      React.createElement(OrderQueueFilterBar, {
        statusFilter: 'cancelled',
        onSelectStatus: vi.fn(),
      })
    );

    expect(html).toContain('Cancelled');
    expect(html).toContain('#e0f2fe'); // selected bg
  });

  it('defaults OrderFulfillmentView selection to the Active (submitted) tab', () => {
    const html = renderToStaticMarkup(
      React.createElement(OrderFulfillmentView, {
        studioId: 'std_1',
        studioName: 'Vikram Mobiles',
      })
    );

    const activeIdx = html.indexOf('Active</button>');
    const buttonStart = html.lastIndexOf('<button', activeIdx);
    const activeBtn = html.slice(buttonStart, activeIdx);
    expect(activeBtn).toContain('#e0f2fe');
  });
});
