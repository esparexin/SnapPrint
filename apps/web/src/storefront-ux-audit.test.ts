import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  CustomerOfflineBanner,
  CustomerStudioInactive,
} from '../app/s/[slug]/customer-status-views.js';
import { DocumentConfigForm } from '../app/s/[slug]/document-config-form.js';
import { createDefaultConfig } from '../app/s/[slug]/document-print-workflow-helpers.js';
import { getOrderStatusLabel } from '../app/s/[slug]/order-confirmation-styles.js';
import { PhotoItemCard } from '../app/s/[slug]/photo-item-card.js';
import { PhotoUploader } from '../app/s/[slug]/photo-uploader.js';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

describe('Storefront UX Audit & Accessibility Fixes', () => {
  it('generates unique orientation select IDs across documents and validates page ranges inline', () => {
    const caps = {
      supportedPaperSizes: ['A4' as const],
      supportsDuplex: false,
      supportedDuplexSizes: [],
      supportsColor: false,
    };
    const html = renderToStaticMarkup(
      React.createElement(
        'div',
        null,
        React.createElement(DocumentConfigForm, {
          config: { ...createDefaultConfig('asset_a'), pageSelection: '1-99' },
          filename: 'a.pdf',
          pageCount: 5,
          capabilities: caps,
          onUpdate: vi.fn(),
          onPreview: vi.fn(),
          onRemove: vi.fn(),
        }),
        React.createElement(DocumentConfigForm, {
          config: createDefaultConfig('asset_b'),
          filename: 'b.pdf',
          pageCount: 5,
          capabilities: caps,
          onUpdate: vi.fn(),
          onPreview: vi.fn(),
          onRemove: vi.fn(),
        })
      )
    );

    expect(html).not.toContain('id="orientation-select"');
    expect(html).not.toContain('<select');
    const radioLabelIds = Array.from(html.matchAll(/aria-labelledby="([^"]+)"/g), (m) => m[1]);
    expect(radioLabelIds).toHaveLength(2);
    expect(radioLabelIds[0]).not.toBe(radioLabelIds[1]);
    const pageInputIds = Array.from(html.matchAll(/<input id="([^"]+)"/g), (m) => m[1]);
    expect(pageInputIds).toHaveLength(2);
    expect(pageInputIds[0]).not.toBe(pageInputIds[1]);
    expect(html).toContain('Page 99 exceeds total document page count of 5.');
    expect(html).toContain('aria-invalid="true"');
  });

  it('renders accessible progressbar, aria-label on delete, and SVG icons without casual emojis in PhotoItemCard', () => {
    const uploadingHtml = renderToStaticMarkup(
      React.createElement(PhotoItemCard, {
        item: {
          id: 'item_up',
          file: new File(['%PDF'], 'notes.pdf', { type: 'application/pdf' }),
          previewUrl: '',
          status: 'uploading',
        },
        onRetry: vi.fn(),
        onCancel: vi.fn(),
        onDelete: vi.fn(),
      })
    );

    expect(uploadingHtml).toContain('role="progressbar"');
    expect(uploadingHtml).toContain('aria-label="Uploading notes.pdf"');
    expect(uploadingHtml).toContain('aria-label="Delete notes.pdf"');
    expect(uploadingHtml).not.toContain('📄');
    expect(uploadingHtml).not.toContain('🗑️');
    expect(uploadingHtml).not.toContain('⚠️');
  });

  it('renders upfront offline banner, friendly inactive notice, and human-readable order status labels', () => {
    const offlineHtml = renderToStaticMarkup(React.createElement(CustomerOfflineBanner));
    expect(offlineHtml).toContain('printer is currently offline');

    const inactiveHtml = renderToStaticMarkup(
      React.createElement(CustomerStudioInactive, {
        studio: {
          id: 'std_1',
          slug: 'demo',
          name: 'Demo Print',
          status: 'suspended',
          currency: 'INR',
          capabilities: {
            supportedPaperSizes: ['A4'],
            supportsColor: false,
            supportsDuplex: false,
            supportedDuplexSizes: [],
            customPaperSizes: [],
          },
          payment: {
            enableCounterPayment: true,
            enableOnlinePayment: false,
            isRazorpayConfirmed: false,
          },
        },
      })
    );
    expect(inactiveHtml).toContain('currently unavailable');
    expect(inactiveHtml).not.toContain('suspended');

    expect(getOrderStatusLabel('submitted')).toBe('Sent to Shop');
    expect(getOrderStatusLabel('processing')).toBe('Printing in Progress');
    expect(getOrderStatusLabel('ready')).toBe('Ready for Counter Pickup');
    expect(getOrderStatusLabel('completed')).toBe('Completed');
  });

  it('shows compact upload box initially and switches to floating + button after first file', () => {
    const emptyHtml = renderToStaticMarkup(
      React.createElement(PhotoUploader, {
        items: [],
        onFilesSelected: vi.fn(),
        onRetry: vi.fn(),
        onCancel: vi.fn(),
        onDelete: vi.fn(),
      })
    );
    expect(emptyHtml).toContain('Add PDF or Photos');
    expect(emptyHtml).not.toContain('sf-fab');

    const withFileHtml = renderToStaticMarkup(
      React.createElement(PhotoUploader, {
        items: [
          {
            id: 'item_1',
            file: new File(['%PDF'], 'doc.pdf', { type: 'application/pdf' }),
            previewUrl: '',
            status: 'completed',
            assetId: 'asset_123',
            pageCount: 3,
          },
        ],
        onFilesSelected: vi.fn(),
        onRetry: vi.fn(),
        onCancel: vi.fn(),
        onDelete: vi.fn(),
      })
    );
    expect(withFileHtml).toContain('sf-fab');
    expect(withFileHtml).toContain('aria-label="Upload additional documents or photos"');
    expect(withFileHtml).not.toContain('Add PDF or Photos');
  });

  it('renders compact collapsed row with chevron and preserves settings toggle', () => {
    const collapsedHtml = renderToStaticMarkup(
      React.createElement(DocumentConfigForm, {
        config: createDefaultConfig('asset_1'),
        filename: 'filename.pdf',
        pageCount: 3,
        isExpanded: false,
        onToggleExpand: vi.fn(),
        onUpdate: vi.fn(),
        onPreview: vi.fn(),
        onRemove: vi.fn(),
      })
    );
    expect(collapsedHtml).toContain('filename.pdf');
    expect(collapsedHtml).toContain('(3 Pages)');
    expect(collapsedHtml).toContain('aria-expanded="false"');
    expect(collapsedHtml).not.toContain('Paper Size');

    const expandedHtml = renderToStaticMarkup(
      React.createElement(DocumentConfigForm, {
        config: createDefaultConfig('asset_1'),
        filename: 'image.jpg',
        pageCount: 1,
        capabilities: {
          supportedPaperSizes: ['A4'],
          supportsDuplex: false,
          supportedDuplexSizes: [],
          supportsColor: true,
        },
        isExpanded: true,
        onToggleExpand: vi.fn(),
        onUpdate: vi.fn(),
        onPreview: vi.fn(),
        onRemove: vi.fn(),
      })
    );
    expect(expandedHtml).toContain('(1 Page)');
    expect(expandedHtml).toContain('aria-expanded="true"');
    expect(expandedHtml).toContain('Paper Size');
    expect(expandedHtml).toContain('Print Type');
    expect(expandedHtml).toContain('Colour');
    expect(expandedHtml).toContain('Copies');
  });
});
