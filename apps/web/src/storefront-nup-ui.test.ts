import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRender } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { DocumentPrintConfig, StudioPublicCapabilities } from '@snapprint/contracts';
import { DocumentOptionsGrid } from '../app/s/[slug]/document-options-grid';
import { formatPrintSettingsSummary } from '../app/s/[slug]/order-confirmation-styles';
import { OrderItemsBreakdown } from '../app/s/[slug]/order-items-breakdown';
import { deriveItemState } from '../app/s/[slug]/storefront-item-state';
import { resolvePreviewNUpFacePlan } from './print-preview-helpers';

const render = untypedRender as (el: React.ReactElement) => string;

const caps: StudioPublicCapabilities = {
  supportedPaperSizes: ['A4'],
  supportsColor: true,
  supportsBlackAndWhite: true,
  supportsDuplex: true,
  supportedDuplexSizes: ['A4'],
};

const basePdfConfig: DocumentPrintConfig = {
  assetId: 'asset_nup_ui_123456',
  paperSize: 'A4',
  colorMode: 'black_and_white',
  sides: 'single_sided',
  orientation: 'auto',
  scaling: 'fit_to_page',
  pageSelection: '1-4',
  pagesPerSheet: 1,
  copies: 1,
};

describe('Phase 4: PDF Pages per Sheet Storefront UI & Preview Helpers', () => {
  it('shows Pages per sheet cards only for multi-page PDFs with >= 2 selected pages and hides for images', () => {
    const multiPdfHtml = render(
      React.createElement(DocumentOptionsGrid, {
        config: basePdfConfig,
        pageCount: 5,
        allowPagesPerSheet: true,
        capabilities: caps,
        adaptiveMode: true,
        onUpdate: vi.fn(),
      })
    );
    expect(multiPdfHtml).toContain('aria-label="Pages per sheet"');
    expect(multiPdfHtml).toContain('>1<');
    expect(multiPdfHtml).toContain('>2<');
    expect(multiPdfHtml).toContain('>3<');
    expect(multiPdfHtml).toContain('>4<');
    expect(multiPdfHtml).toContain('Back-to-Back');

    const singleSelectedPageHtml = render(
      React.createElement(DocumentOptionsGrid, {
        config: { ...basePdfConfig, pageSelection: '2' },
        pageCount: 5,
        allowPagesPerSheet: true,
        capabilities: caps,
        adaptiveMode: true,
        onUpdate: vi.fn(),
      })
    );
    expect(singleSelectedPageHtml).not.toContain('aria-label="Pages per sheet"');
    expect(singleSelectedPageHtml).not.toContain('Back-to-Back');

    const imageHtml = render(
      React.createElement(DocumentOptionsGrid, {
        config: { ...basePdfConfig, pageSelection: 'all' },
        pageCount: 1,
        allowPagesPerSheet: false,
        capabilities: caps,
        adaptiveMode: true,
        onUpdate: vi.fn(),
      })
    );
    expect(imageHtml).not.toContain('aria-label="Pages per sheet"');
  });

  it('hides duplex rates when N-up compresses printed faces to 1 sheet side', () => {
    const fourUpOnFourPagesHtml = render(
      React.createElement(DocumentOptionsGrid, {
        config: { ...basePdfConfig, pageSelection: '1-4', pagesPerSheet: 4 },
        pageCount: 4,
        allowPagesPerSheet: true,
        capabilities: caps,
        adaptiveMode: true,
        onUpdate: vi.fn(),
      })
    );
    expect(fourUpOnFourPagesHtml).toContain('aria-label="Pages per sheet"');
    expect(fourUpOnFourPagesHtml).not.toContain('Back-to-Back');

    const itemState = deriveItemState({
      doc: {
        assetId: 'asset_nup_ui_123456',
        filename: 'notes.pdf',
        mimeType: 'application/pdf',
        pageCount: 4,
      },
      config: { ...basePdfConfig, pageSelection: '1-4', pagesPerSheet: 4 },
      pageCount: 4,
      capabilities: caps,
    });
    expect(itemState.applicableSettings.showPagesPerSheet).toBe(true);
    expect(itemState.applicableSettings.showSides).toBe(false);
  });

  it('matches N-up preview sheet geometry and renders pagesPerSheet summary badge in OrderItemsBreakdown', () => {
    const face2up = resolvePreviewNUpFacePlan(
      [
        { w: 595.28, h: 841.89 },
        { w: 595.28, h: 841.89 },
      ],
      { ...basePdfConfig, pagesPerSheet: 2, orientation: 'auto' },
      undefined,
      caps
    );
    expect(face2up.orientation).toBe('landscape');
    expect(face2up.cols).toBe(2);
    expect(face2up.rows).toBe(1);
    expect(face2up.slots).toHaveLength(2);

    const summaryHtml = render(
      React.createElement(OrderItemsBreakdown, {
        items: [
          {
            assetId: 'asset_nup_ui_123456',
            filename: 'notes.pdf',
            paperSize: 'A4',
            colorMode: 'black_and_white',
            sides: 'single_sided',
            orientation: 'landscape',
            scaling: 'fit_to_page',
            pageSelection: '1-4',
            pagesPerSheet: 2,
            copies: 1,
            documentPageCount: 4,
            selectedPagesCount: 4,
            sheetsCount: 2,
            unitPriceMinor: 200,
            subtotalMinor: 400,
          },
        ],
      })
    );
    expect(summaryHtml).toContain('2/sheet');
    expect(summaryHtml).toContain('2 sheets');
    expect(
      formatPrintSettingsSummary({
        assetId: 'asset_nup_ui_123456',
        filename: 'notes.pdf',
        paperSize: 'A4',
        colorMode: 'black_and_white',
        sides: 'single_sided',
        orientation: 'landscape',
        scaling: 'fit_to_page',
        pageSelection: '1-4',
        pagesPerSheet: 2,
        copies: 1,
        documentPageCount: 4,
        selectedPagesCount: 4,
        sheetsCount: 2,
        unitPriceMinor: 200,
        subtotalMinor: 400,
      })
    ).toContain('2/sheet');
  });
});
