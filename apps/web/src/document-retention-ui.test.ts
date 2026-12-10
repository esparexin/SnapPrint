import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { OrderRecord, QuoteItemBreakdown } from '@snapprint/contracts';
import { DOCUMENT_EXPIRED_PRINT_MESSAGE } from '@snapprint/domain';
import { OrderQueueActions } from '../app/components/order-queue-actions.js';
import { OrderQueueDocumentRow } from '../app/components/order-queue-document-row.js';
import { computeServerClockOffsetMs } from '../app/hooks/use-shared-retention-clock.js';
import { mapAssetsToUploadItems } from '../app/s/[slug]/document-upload-helpers.js';
import { toCompletedDocs } from '../app/s/[slug]/document-print-workflow-helpers.js';
import { mapOrderSubmitError } from '../app/s/[slug]/order-summary-styles.js';
import { PhotoUploader } from '../app/s/[slug]/photo-uploader.js';
import { OrderApiError } from '../src/order-client.js';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

describe('Document Retention UI & Countdown', () => {
  const baseOrder: OrderRecord = {
    orderId: 'ord_ret_ui_1',
    orderNumber: 'ORD-201',
    studioId: 'std_1',
    sessionId: 'sess_1',
    idempotencyKey: 'idem_1',
    items: [],
    totalSheets: 1,
    totalAmountMinor: 200,
    paidAmountMinor: 200,
    currency: 'INR',
    status: 'submitted',
    paymentStatus: 'PAID',
    events: [],
    createdAt: '2026-12-10T00:00:00.000Z',
    updatedAt: '2026-12-10T00:00:00.000Z',
  };

  const baseItem: QuoteItemBreakdown = {
    assetId: 'asset_ui_1',
    filename: 'Application_Very_Long_Document_Name_For_Responsive_Check.pdf',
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
    uploadedAt: '2026-12-10T00:00:00.000Z',
    expiresAt: '2026-12-11T00:00:00.000Z',
    deletionStatus: 'active',
  };

  it('renders inline countdown beside filename across >1h, <1h warning, <1m, Deletion pending, and Deleted states', () => {
    const now23h45m = Date.parse('2026-12-10T00:15:00.000Z');
    const html23h = renderToStaticMarkup(
      React.createElement(OrderQueueDocumentRow, {
        order: baseOrder,
        item: { ...baseItem, filename: 'Application.pdf' },
        retentionNowMs: now23h45m,
        onPreview: vi.fn(),
      })
    );
    expect(html23h).toContain('Application.pdf');
    expect(html23h).toContain('23h 45m');
    expect(html23h).toContain('<svg');

    const now45m = Date.parse('2026-12-10T23:15:00.000Z');
    const htmlWarning = renderToStaticMarkup(
      React.createElement(OrderQueueDocumentRow, {
        order: baseOrder,
        item: { ...baseItem, filename: 'Report.pdf' },
        retentionNowMs: now45m,
        onPreview: vi.fn(),
      })
    );
    expect(htmlWarning).toContain('45m');
    expect(htmlWarning).toContain('#b45309');

    const now30s = Date.parse('2026-12-10T23:59:30.000Z');
    const htmlSubMin = renderToStaticMarkup(
      React.createElement(OrderQueueDocumentRow, {
        order: baseOrder,
        item: { ...baseItem, filename: 'Short.pdf' },
        retentionNowMs: now30s,
        onPreview: vi.fn(),
      })
    );
    expect(htmlSubMin).toContain('&lt;1m');

    const nowExpired = Date.parse('2026-12-11T00:00:00.000Z');
    const htmlPending = renderToStaticMarkup(
      React.createElement(OrderQueueDocumentRow, {
        order: baseOrder,
        item: { ...baseItem, filename: 'Document.pdf' },
        retentionNowMs: nowExpired,
        onPreview: vi.fn(),
      })
    );
    expect(htmlPending).toContain('Deletion pending');

    const htmlDeleted = renderToStaticMarkup(
      React.createElement(OrderQueueDocumentRow, {
        order: baseOrder,
        item: { ...baseItem, filename: 'Notes.pdf', isDeleted: true, deletionStatus: 'deleted' },
        retentionNowMs: nowExpired,
        onPreview: vi.fn(),
      })
    );
    expect(htmlDeleted).toContain('Deleted');
    expect(htmlDeleted).not.toContain('Deletion pending');
  });

  it('hides Print Now and Retry Print actions immediately after expiry while preserving Delete Now on completed orders', () => {
    const nowExpired = Date.parse('2026-12-11T00:00:00.000Z');
    const expiredSubmittedHtml = renderToStaticMarkup(
      React.createElement(OrderQueueActions, {
        order: { ...baseOrder, status: 'submitted', items: [baseItem] },
        updating: false,
        retentionNowMs: nowExpired,
        onStatusChange: vi.fn(),
        onPreviewItem: vi.fn(),
      })
    );
    expect(expiredSubmittedHtml).not.toContain('Print Now');
    expect(expiredSubmittedHtml).toContain('Expired');
    expect(expiredSubmittedHtml).toContain('disabled=""');

    const expiredCompletedHtml = renderToStaticMarkup(
      React.createElement(OrderQueueActions, {
        order: { ...baseOrder, status: 'completed', items: [baseItem] },
        updating: false,
        retentionNowMs: nowExpired,
        onStatusChange: vi.fn(),
        onPreviewItem: vi.fn(),
        onDeleteDocument: vi.fn(),
      })
    );
    expect(expiredCompletedHtml).toContain('Delete Now');
  });

  it('renders storefront 24-hour retention notice, filters expired docs, and maps expired error message', () => {
    const uploaderHtml = renderToStaticMarkup(
      React.createElement(PhotoUploader, {
        items: [],
        onFilesSelected: vi.fn(),
        onRetry: vi.fn(),
        onCancel: vi.fn(),
        onDelete: vi.fn(),
      })
    );
    expect(uploaderHtml).toContain('Uploaded documents are automatically deleted after 24 hours.');

    const expiredIso = new Date(Date.now() - 1000).toISOString();
    const activeIso = new Date(Date.now() + 3600_000).toISOString();
    const mapped = mapAssetsToUploadItems(
      [
        {
          assetId: 'asset_expired_front_12',
          studioId: 'std_1',
          sessionId: 'sess_12345678901234',
          originalFilename: 'old.pdf',
          mimeType: 'application/pdf',
          fileSizeBytes: 100,
          storageKey: 'studios/std_1/sess/asset_expired_front_12/old.pdf',
          createdAt: new Date(Date.now() - 90_000_000).toISOString(),
          expiresAt: expiredIso,
          deletionStatus: 'active',
        },
        {
          assetId: 'asset_active_front_123',
          studioId: 'std_1',
          sessionId: 'sess_12345678901234',
          originalFilename: 'new.pdf',
          mimeType: 'application/pdf',
          fileSizeBytes: 100,
          storageKey: 'studios/std_1/sess/asset_active_front_123/new.pdf',
          createdAt: new Date().toISOString(),
          expiresAt: activeIso,
          deletionStatus: 'active',
        },
      ],
      'demo',
      'sess_12345678901234',
      'tok'
    );
    expect(mapped.map((m) => m.assetId)).toEqual(['asset_active_front_123']);

    const completed = toCompletedDocs([
      {
        id: '1',
        file: new File([], 'exp.pdf', { type: 'application/pdf' }),
        previewUrl: '',
        status: 'completed',
        assetId: 'asset_1',
        expiresAt: expiredIso,
      },
      {
        id: '2',
        file: new File([], 'ok.pdf', { type: 'application/pdf' }),
        previewUrl: '',
        status: 'completed',
        assetId: 'asset_2',
        expiresAt: activeIso,
      },
    ]);
    expect(completed.map((d) => d.assetId)).toEqual(['asset_2']);

    expect(mapOrderSubmitError(new OrderApiError('expired', 410, 'DOCUMENT_EXPIRED'), 'demo')).toBe(
      DOCUMENT_EXPIRED_PRINT_MESSAGE
    );

    expect(
      computeServerClockOffsetMs('2026-12-10T10:05:00.000Z', Date.parse('2026-12-10T10:00:00.000Z'))
    ).toBe(300_000);
  });
});
