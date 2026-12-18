import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { OrderRecord } from '@snapprint/contracts';
import { OrderConfirmationView } from '../app/s/[slug]/order-confirmation-view.js';

const render = untypedRenderToStaticMarkup as (el: React.ReactElement) => string;

const baseOrder: OrderRecord = {
  orderId: 'ord_1234567890123456',
  orderNumber: 'ORD-56E89A',
  studioId: 'std_1234567890123456',
  sessionId: 'ses_1234567890123456',
  idempotencyKey: 'idem_12345678',
  currency: 'INR',
  status: 'submitted',
  paymentStatus: 'UNPAID',
  paidAmountMinor: 0,
  totalAmountMinor: 200,
  totalSheets: 1,
  items: [
    {
      assetId: 'ast_1234567890123456',
      filename: '546A7712.JPG',
      paperSize: 'A4',
      colorMode: 'color',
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
    },
  ],
  events: [],
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

describe('OrderConfirmationView Mobile-First Compact Layout', () => {
  it('renders Print Details label-value layout and mobile sticky CTA', () => {
    const html = render(
      React.createElement(OrderConfirmationView, {
        order: baseOrder,
        studioName: 'Vikram Mobiles',
        slug: 'vikram-mobiles',
        onNewOrder: vi.fn(),
      })
    );

    expect(html).toContain('Print Details');
    expect(html).not.toContain('Print Settings Manifest');
    expect(html).toContain('Document');
    expect(html).toContain('546A7712.JPG');
    expect(html).toContain('Print Format');
    expect(html).toContain('A4 · Color · Single-sided');
    expect(html).toContain('Copies');
    expect(html).toContain('1 (1 sheet)');
    expect(html).toContain('Total Amount');
    expect(html).toContain('₹2.00');
    expect(html).not.toContain('>Amount<');

    expect(html).toContain('sf-confirm-cta-desktop');
    expect(html).toContain('sf-sticky-bar sf-sticky-bar--mobile-only');
    expect(html).toContain('sf-confirm-cta-mobile');
    expect(html).toContain('Print Another Document');
  });

  it('renders per-item Amount rows when order contains multiple items', () => {
    const multiOrder: OrderRecord = {
      ...baseOrder,
      totalAmountMinor: 800,
      totalSheets: 4,
      items: [
        baseOrder.items[0],
        {
          ...baseOrder.items[0],
          assetId: 'ast_second_document',
          filename: 'notes.pdf',
          colorMode: 'black_and_white',
          sides: 'double_sided',
          sheetsCount: 3,
          copies: 2,
          subtotalMinor: 600,
        },
      ],
    };

    const html = render(
      React.createElement(OrderConfirmationView, {
        order: multiOrder,
        studioName: 'Vikram Mobiles',
        slug: 'vikram-mobiles',
        onNewOrder: vi.fn(),
      })
    );

    expect(html).toContain('Amount');
    expect(html).toContain('2 (3 sheets)');
    expect(html).toContain('₹6.00');
    expect(html).toContain('₹8.00');
  });

  it('keeps fixed bottom CTA clearance, compact footer spacing, and content-driven Storefront height without forced 100dvh', () => {
    const css = fs.readFileSync(path.resolve(__dirname, '../app/globals.css'), 'utf-8');
    const studioView = fs.readFileSync(
      path.resolve(__dirname, '../app/s/[slug]/customer-studio-view.tsx'),
      'utf-8'
    );
    const workflow = fs.readFileSync(
      path.resolve(__dirname, '../app/s/[slug]/document-print-workflow.tsx'),
      'utf-8'
    );

    expect(css).toContain('.sf-sticky-bar--mobile-only');
    expect(css).toMatch(/\.sf-sticky-bar\s*\{[\s\S]*?position:\s*fixed;/);
    expect(css).toMatch(/\.sf-fab-wrap\s*\{[\s\S]*?position:\s*fixed;/);
    expect(css).toContain(
      ".sf-shell:not([data-keyboard-open='true']):has(.sf-sticky-bar:not(.sf-sticky-bar--mobile-only))"
    );
    expect(css).toContain('--sf-cta-clearance: calc(72px + env(safe-area-inset-bottom, 0px));');
    expect(css).toContain('--sf-fab-clearance: calc(124px + env(safe-area-inset-bottom, 0px));');
    expect(css).toContain('.sf-confirm-cta-desktop');
    expect(css).toContain('html:has(.sf-main)');
    expect(css).toContain('min-height: 0;');
    expect(css).not.toContain('min-height: 100dvh;');
    expect(css).not.toContain('margin-top: auto;');
    expect(css).not.toContain('.sf-session-banner');
    expect(studioView).not.toContain('Private Session Active');
    expect(workflow).toContain('hasUploadFlowContent');
  });

  it('aligns Pages and Copies from the top with contained focus rings and keyboard-aware CTA/FAB rules', () => {
    const css = fs.readFileSync(path.resolve(__dirname, '../app/globals.css'), 'utf-8');
    const studioView = fs.readFileSync(
      path.resolve(__dirname, '../app/s/[slug]/customer-studio-view.tsx'),
      'utf-8'
    );

    expect(css).toContain('align-items: start;');
    expect(css).not.toContain('.sf-configure--fullscreen .sf-doc-card');
    expect(css).toContain('.sf-stepper-btn:focus-visible');
    expect(css).toContain('outline-offset: -2px;');
    expect(css).toContain(".sf-shell[data-keyboard-open='true'] :is(.sf-sticky-bar, .sf-fab-wrap)");
    expect(css).toContain("html:has(.sf-main):has(.sf-shell[data-keyboard-open='true'])");
    expect(studioView).toContain('data-keyboard-open={isKeyboardOpen');
  });
});
