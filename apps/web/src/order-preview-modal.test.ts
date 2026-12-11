import React from 'react';
import { describe, expect, it, vi } from 'vitest';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup } from 'react-dom/server';
import { OrderPreviewBody } from '../app/components/order-preview-body';
import { OrderPreviewActions } from '../app/components/order-preview-actions';

describe('Order Preview UI Components', () => {
  it('renders loading state with aria-live and status role', () => {
    const html = renderToStaticMarkup(
      React.createElement(OrderPreviewBody, {
        isCancelled: false,
        isDeleted: false,
        loading: true,
        error: null,
        blobUrl: null,
        mimeType: null,
        filename: 'document.pdf',
        orderNumber: 'ORD-101',
        onRetry: vi.fn(),
      })
    );
    expect(html).toContain('role="status"');
    expect(html).toContain('aria-live="polite"');
    expect(html).toContain('Loading document preview...');
  });

  it('renders application-level error banner with retry button on error', () => {
    const html = renderToStaticMarkup(
      React.createElement(OrderPreviewBody, {
        isCancelled: false,
        isDeleted: false,
        loading: false,
        error: 'Payment is required before previewing or downloading order documents.',
        blobUrl: null,
        mimeType: null,
        filename: 'document.pdf',
        orderNumber: 'ORD-101',
        onRetry: vi.fn(),
      })
    );
    expect(html).toContain('role="alert"');
    expect(html).toContain('Document Preview Unavailable');
    expect(html).toContain('Payment is required before previewing');
    expect(html).toContain('↻ Retry Loading');
  });

  it('renders image preview when MIME type is an image', () => {
    const html = renderToStaticMarkup(
      React.createElement(OrderPreviewBody, {
        isCancelled: false,
        isDeleted: false,
        loading: false,
        error: null,
        blobUrl: 'blob:http://localhost:3000/123-abc',
        mimeType: 'image/png',
        filename: 'receipt.png',
        orderNumber: 'ORD-101',
        onRetry: vi.fn(),
      })
    );
    expect(html).toContain('<img');
    expect(html).toContain('receipt.png');
    expect(html).not.toContain('<iframe');
  });

  it('renders read-only PDF canvas viewer without iframe, download, print, share, or config controls', () => {
    const pdfBlob = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
    const html = renderToStaticMarkup(
      React.createElement(OrderPreviewBody, {
        isCancelled: false,
        isDeleted: false,
        loading: false,
        error: null,
        blob: pdfBlob,
        blobUrl: 'blob:http://localhost:3000/456-def',
        mimeType: 'application/pdf',
        filename: 'contract.pdf',
        orderNumber: 'ORD-102',
        onRetry: vi.fn(),
      })
    );
    expect(html).toContain('Read-only PDF preview: contract.pdf');
    expect(html).toContain('<canvas');
    expect(html).not.toContain('<iframe');
    expect(html).not.toContain('Download');
    expect(html).not.toContain('Open in New Tab');
    expect(html).not.toContain('Paper Size');
    expect(html).not.toContain('Adjust');
  });

  it('renders Close and Delete Now actions without Download File button', () => {
    const activeHtml = renderToStaticMarkup(
      React.createElement(OrderPreviewActions, {
        isCompleted: false,
        isDeleted: false,
        filename: 'doc.pdf',
        orderId: 'ord_1',
        assetId: 'asset_1',
        onClose: vi.fn(),
        onDeleteDocument: vi.fn(),
      })
    );
    expect(activeHtml).not.toContain('Download File');
    expect(activeHtml).toContain('Close');
    expect(activeHtml).not.toContain('Delete Now');

    const completedHtml = renderToStaticMarkup(
      React.createElement(OrderPreviewActions, {
        isCompleted: true,
        isDeleted: false,
        filename: 'doc.pdf',
        orderId: 'ord_1',
        assetId: 'asset_1',
        onClose: vi.fn(),
        onDeleteDocument: vi.fn(),
      })
    );
    expect(completedHtml).not.toContain('Download File');
    expect(completedHtml).toContain('Delete Now');
    expect(completedHtml).toContain('Close');
  });
});
