import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_SEARCH_DEBOUNCE_MS } from '@snapprint/contracts';
import { AdminSearchInput } from '../app/admin/admin-search-input';
import { OrderQueueFilterBar } from '../app/components/order-queue-filter-bar';
import { PrintQueuePanel } from '../app/components/print-queue-panel';
import { PrinterRowStatusControls } from '../app/components/printer-row-status-controls';
import { getPrinterStatusSelectStyle } from '../app/components/printer-compact-styles';
import { SearchInput } from '../app/components/search-input';
import { ShopActivatedCard } from '../app/components/shop-activated-card';
import { operatorRequestKey } from './operator-requests';
import { RequestStore, resetAuthenticatedRequests } from './request-store';

const renderHtml = untypedRenderToStaticMarkup as (el: React.ReactElement) => string;

afterEach(() => {
  resetAuthenticatedRequests();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Platform-Wide Centralization, Debounce & Layout Regressions', () => {
  it('uses canonical debounce duration and prevents stale RequestStore responses from overwriting newer queries', async () => {
    vi.useFakeTimers();
    expect(ADMIN_SEARCH_DEBOUNCE_MS).toBe(250);
    const store = new RequestStore();
    let oldSignal!: AbortSignal;
    let finishOld!: (val: { tag: string }) => void;

    const keyA = operatorRequestKey('std_1', 'orders', 'open', 20, 0, 'first');
    const keyB = operatorRequestKey('std_1', 'orders', 'open', 20, 0, 'second');

    const unsubOld = store.subscribe(
      keyA,
      (signal) => {
        oldSignal = signal;
        return new Promise((resolve) => {
          finishOld = resolve;
        });
      },
      {},
      vi.fn()
    );
    await vi.advanceTimersByTimeAsync(1);
    unsubOld();
    await vi.advanceTimersByTimeAsync(1);
    expect(oldSignal.aborted).toBe(true);

    const fastResult = await store.read(keyB, async () => ({ tag: 'fresh-second' }));
    finishOld?.({ tag: 'stale-first' });
    await vi.advanceTimersByTimeAsync(1);

    expect(fastResult).toEqual({ tag: 'fresh-second' });
    expect(store.snapshot<{ tag: string }>(keyB).data).toEqual({ tag: 'fresh-second' });
    store.clear([]);
  });

  it('prevents .sp-select inline padding overrides so dropdown chevrons never overlap labels', () => {
    const selectStyle = getPrinterStatusSelectStyle('#f8fafc', '#0f172a');
    expect(selectStyle.padding).toBeUndefined();
    expect(selectStyle.paddingRight).toBeUndefined();
    expect(selectStyle.paddingInlineEnd).toBeUndefined();

    const html = renderHtml(
      React.createElement(PrinterRowStatusControls, {
        printer: {
          id: 'prn_1',
          studioId: 'std_1',
          name: 'Canon IR-ADV',
          driverName: 'Canon Driver',
          role: 'primary',
          isColorSupported: true,
          printMode: 'both',
          supportedPaperSizes: ['A4'],
          duplexSupport: 'supported',
          status: 'online',
          lastSeenAt: '2026-12-19T00:00:00.000Z',
        },
        isOnline: true,
        isUpdating: false,
      })
    );
    expect(html).toContain('sp-control sp-control--compact sp-select');
    expect(html).not.toContain('padding:4px 8px');
  });

  it('wires centralized SearchInput across Admin, Operator Orders, and Operator Print Queue', () => {
    const searchHtml = renderHtml(
      React.createElement(SearchInput, {
        id: 'shared-search',
        value: 'alpha',
        onChange: vi.fn(),
        placeholder: 'Search...',
        ariaLabel: 'Search',
      })
    );
    const adminSearchHtml = renderHtml(
      React.createElement(AdminSearchInput, {
        id: 'admin-search',
        value: '',
        onChange: vi.fn(),
        placeholder: 'Search studios...',
        ariaLabel: 'Search studios',
      })
    );
    const ordersBarHtml = renderHtml(
      React.createElement(OrderQueueFilterBar, {
        statusFilter: 'open',
        onSelectStatus: vi.fn(),
        searchTerm: 'ORD-1',
        onSearchChange: vi.fn(),
      })
    );
    const printQueueHtml = renderHtml(
      React.createElement(PrintQueuePanel, { studioId: 'std_1', live: false })
    );

    expect(searchHtml).toContain('sp-search-wrap');
    expect(adminSearchHtml).toContain('sp-search-wrap admin-search-wrap');
    expect(ordersBarHtml).toContain('id="operator-orders-search"');
    expect(printQueueHtml).toContain('id="operator-print-queue-search"');
  });

  it('removes casual emojis in onboarding confirmation and enforces SlideToPay lane clearance', () => {
    const activatedHtml = renderHtml(
      React.createElement(ShopActivatedCard, {
        publicUrl: 'https://snapprint.in/s/demo',
        onGoToDashboard: vi.fn(),
      })
    );
    expect(activatedHtml).not.toContain('🎉');
    expect(activatedHtml).toContain('Shop Successfully Activated!');

    const css = fs.readFileSync(path.resolve(process.cwd(), 'apps/web/app/globals.css'), 'utf8');
    expect(css).toContain('width: calc(50% - 36px);');
    expect(css).toContain(
      '.portal-section-card {\n  width: 100%;\n  background-color: #ffffff;\n  border: 1px solid #e2e8f0;\n  border-radius: 12px;\n  overflow: visible;'
    );
  });
});
