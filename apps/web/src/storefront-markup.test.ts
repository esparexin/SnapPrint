import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;
import { CustomerStudioHeader } from '../app/s/[slug]/customer-status-views.js';
import { DocumentCopiesStepper } from '../app/s/[slug]/document-copies-stepper.js';
import { StorefrontConfigureCard } from '../app/s/[slug]/storefront-configure-card.js';
import { deriveItemState } from '../app/s/[slug]/storefront-item-state.js';
import { OrderCustomerForm } from '../app/s/[slug]/order-customer-form.js';
import { OrderItemsBreakdown } from '../app/s/[slug]/order-items-breakdown.js';
import { OrderStickyCtaBar } from '../app/s/[slug]/order-sticky-cta-bar.js';
import { PhotoUploader } from '../app/s/[slug]/photo-uploader.js';
import {
  createDefaultConfig,
  inferUploadMimeType,
  reconcileDocumentConfigs,
  resolvePreviewTarget,
  validateAndQueueFiles,
} from '../app/s/[slug]/document-print-workflow-helpers.js';

describe('Storefront Markup, Accessibility & Helper Logic', () => {
  it('renders accessible polite upload/delete success and assertive error banners in PhotoUploader', () => {
    const cbs = {
      onDismissFeedback: vi.fn(),
      onFilesSelected: vi.fn(),
      onRetry: vi.fn(),
      onCancel: vi.fn(),
      onDelete: vi.fn(),
    };
    const successHtml = renderToStaticMarkup(
      React.createElement(PhotoUploader, {
        ...cbs,
        items: [],
        feedback: { kind: 'success', message: 'Uploaded "syllabus.pdf" successfully.' },
      })
    );
    expect(successHtml).toContain('role="status"');
    expect(successHtml).toContain('aria-live="polite"');
    expect(successHtml).toContain('Uploaded &quot;syllabus.pdf&quot; successfully.');
    expect(successHtml).toContain('aria-label="Dismiss status message"');

    const errorHtml = renderToStaticMarkup(
      React.createElement(PhotoUploader, {
        ...cbs,
        items: [],
        feedback: { kind: 'error', message: 'Failed to delete "photo.png".' },
      })
    );
    expect(errorHtml).toContain('role="alert"');
    expect(errorHtml).toContain('aria-live="assertive"');
    expect(errorHtml).toContain('Failed to delete &quot;photo.png&quot;.');
  });

  it('renders accessible Remove state and disables button while removing in StorefrontConfigureCard', () => {
    const doc = {
      assetId: 'asset_1234567890abcdef',
      filename: 'report.pdf',
      mimeType: 'application/pdf',
      pageCount: 4,
    };
    const config = createDefaultConfig('asset_1234567890abcdef');
    const caps = {
      supportedPaperSizes: ['A4' as const, 'A3' as const],
      supportsDuplex: false,
      supportedDuplexSizes: [],
      supportsColor: false,
    };
    const itemState = deriveItemState({ doc, config, pageCount: 4, capabilities: caps });
    const renderCard = (isRemoving: boolean) =>
      renderToStaticMarkup(
        React.createElement(StorefrontConfigureCard, {
          doc,
          config,
          itemState,
          capabilities: caps,
          isRemoving,
          onUpdate: vi.fn(),
          onPreviewModal: vi.fn(),
          onRemove: vi.fn(),
          printRates: {
            A4: {
              black_and_white: { singleSidedMinor: 200, doubleSidedMinor: 300 },
              color: { singleSidedMinor: 1000, doubleSidedMinor: 1800 },
            },
          },
        })
      );
    const idleHtml = renderCard(false);
    expect(idleHtml).toContain('aria-label="Remove report.pdf"');
    expect(idleHtml).toContain('aria-label="Quick preview report.pdf"');
    expect(idleHtml).toContain('role="radiogroup"');
    expect(idleHtml).toContain('aria-label="Paper Size"');
    expect(idleHtml).toContain('aria-label="Orientation"');
    expect(idleHtml).not.toContain('▯');
    expect(idleHtml.match(/<button[^>]*aria-label="Remove report\.pdf"[^>]*>/)?.[0]).not.toContain(
      'disabled=""'
    );
    expect(idleHtml).toContain('aria-label="Decrease copies" disabled=""');

    const removingHtml = renderCard(true);
    expect(removingHtml).toContain('title="Removing..."');
    expect(removingHtml.match(/<button[^>]*aria-label="Remove report\.pdf"[^>]*>/)?.[0]).toContain(
      'disabled=""'
    );
  });

  it('renders left-aligned storefront header lockup without tagline, showing address when set', () => {
    const headerHtml = renderToStaticMarkup(
      React.createElement(CustomerStudioHeader, {
        studio: {
          name: 'Vikram Mobiles',
          contactPhone: '9876543210',
          address: 'Shop #4, Main Road, Hanamkonda',
        },
      })
    );
    expect(headerHtml).toContain('sf-header');
    expect(headerHtml).toContain('sf-brand-logo');
    expect(headerHtml).toContain('Vikram Mobiles');
    expect(headerHtml).toContain('sf-studio-address');
    expect(headerHtml).toContain('Shop #4, Main Road, Hanamkonda');
    expect(headerHtml).not.toContain('sf-studio-tagline');
    expect(headerHtml).not.toContain('Xerox &amp; Digital Document Printing');

    const singlePageImg = {
      assetId: 'asset_1234567890abcdef',
      filename: '2.png',
      mimeType: 'image/png',
      pageCount: 1,
    };
    const singlePageCfg = createDefaultConfig('asset_1234567890abcdef');
    const singlePageConfigHtml = renderToStaticMarkup(
      React.createElement(StorefrontConfigureCard, {
        doc: singlePageImg,
        config: singlePageCfg,
        itemState: deriveItemState({ doc: singlePageImg, config: singlePageCfg, pageCount: 1 }),
        onUpdate: vi.fn(),
        onRemove: vi.fn(),
      })
    );
    expect(singlePageConfigHtml).toContain('Image file');
    expect(singlePageConfigHtml).toContain('aria-label="Decrease copies"');
    expect(singlePageConfigHtml).toContain('aria-label="Increase copies"');
    expect(
      renderToStaticMarkup(
        React.createElement(DocumentCopiesStepper, {
          config: singlePageCfg,
          isSinglePage: true,
          pageCount: 1,
          onUpdate: vi.fn(),
        })
      )
    ).toContain('1 (Single page)');

    const breakdownHtml = renderToStaticMarkup(
      React.createElement(OrderItemsBreakdown, {
        items: [
          {
            assetId: 'asset_1234567890abcdef',
            filename: '2.png',
            paperSize: 'A4',
            colorMode: 'black_and_white',
            sides: 'single_sided',
            orientation: 'portrait',
            scaling: 'fit_to_page',
            pageSelection: 'all',
            copies: 1,
            documentPageCount: 1,
            selectedPagesCount: 1,
            sheetsCount: 1,
            unitPriceMinor: 200,
            subtotalMinor: 200,
          },
        ],
      })
    );
    expect(breakdownHtml).toContain('1 sheet × 1 copy');

    const stickyHtml = renderToStaticMarkup(
      React.createElement(OrderStickyCtaBar, {
        quote: null,
        loadingQuote: false,
        submitting: false,
        isAcceptingOrders: false,
        onSubmit: vi.fn(),
      })
    );
    expect(stickyHtml).toContain('sf-sticky-bar');
    expect(stickyHtml).toContain('Printer Offline');
  });

  it('infers MIME types cleanly, reconciles configs on delete, and resolves preview targets', () => {
    expect(inferUploadMimeType({ name: 'scan.PDF', type: '' })).toBe('application/pdf');
    expect(inferUploadMimeType({ name: 'photo.jpg', type: '' })).toBe('image/jpeg');
    expect(inferUploadMimeType({ name: 'img.png', type: 'image/png' })).toBe('image/png');
    expect(
      inferUploadMimeType({ name: 'script.exe', type: 'application/x-msdownload' })
    ).toBeNull();

    const pdfDoc = { assetId: 'asset_pdf_1234567890', filename: 'a.pdf', pageCount: 3 };
    const pngDoc = { assetId: 'asset_png_1234567890', filename: 'b.png', pageCount: 1 };
    const customPdfConfig = { ...createDefaultConfig(pdfDoc.assetId), copies: 4 };

    const reconciled = reconcileDocumentConfigs(
      [pdfDoc],
      [customPdfConfig, createDefaultConfig(pngDoc.assetId)]
    );
    expect(reconciled).toEqual([customPdfConfig]);
    expect(resolvePreviewTarget([pdfDoc], reconciled, pngDoc.assetId)).toBeNull();
    expect(resolvePreviewTarget([pdfDoc], reconciled, pdfDoc.assetId)?.config.copies).toBe(4);

    const { queued, error } = validateAndQueueFiles(
      [
        new File(['%PDF'], 'doc.pdf', { type: 'application/pdf' }),
        new File(['bad'], 'bad.txt', { type: 'text/plain' }),
      ],
      0,
      () => 'blob:mock'
    );
    expect(queued).toHaveLength(1);
    expect(queued[0].mimeType).toBe('application/pdf');
    expect(error).toContain('not a supported document format');
  });

  it('avoids premature validation while typing mobile numbers and shows inline errors on submit or failure', () => {
    const cbs = { onChangeName: vi.fn(), onChangePhone: vi.fn() };
    const phoneHtml = (n: string, p: string, focusPhoneSignal = 0) =>
      renderToStaticMarkup(
        React.createElement(OrderCustomerForm, {
          ...cbs,
          customerName: n,
          customerPhone: p,
          focusPhoneSignal,
        })
      );
    [phoneHtml('', ''), phoneHtml('Ravi', '98765'), phoneHtml('Ravi', '9876543210')].forEach(
      (html) => {
        expect(html).not.toContain('role="alert"');
        expect(html).not.toContain('aria-invalid="true"');
      }
    );
    const incompleteSubmittedHtml = phoneHtml('Ravi', '98765', 1);
    expect(incompleteSubmittedHtml).toContain('role="alert"');
    expect(incompleteSubmittedHtml).toContain('Please enter a valid 10-digit mobile number.');
    expect(incompleteSubmittedHtml).toContain('aria-invalid="true"');
  });
});
