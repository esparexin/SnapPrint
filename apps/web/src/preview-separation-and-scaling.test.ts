import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { DocumentPrintConfig, StudioPublicCapabilities } from '@snapprint/contracts';
import { PrintPreviewSurface } from '../app/components/print-preview-surface.js';
import { formatPreviewCaption, resolvePreviewSheetGeometry } from './print-preview-helpers.js';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

const basePdfConfig: DocumentPrintConfig = {
  assetId: 'ast_scale_1234567890ab',
  paperSize: 'A4',
  colorMode: 'color',
  sides: 'single_sided',
  orientation: 'portrait',
  scaling: 'fit_to_page',
  pageSelection: '1',
  copies: 1,
};

const capsWithMargins: StudioPublicCapabilities = {
  supportedPaperSizes: ['A4', 'A3', 'A5'],
  supportsColor: true,
  supportsBlackAndWhite: true,
  supportsDuplex: false,
  supportedDuplexSizes: [],
  supportsAdvancedScaling: true,
  supportedScalings: ['fit_to_page', 'shrink_to_fit', 'actual_size'],
  printableMarginsMm: { topMm: 10, rightMm: 10, bottomMm: 10, leftMm: 10 },
};

describe('Print Preview Scaling & Margin Parity', () => {
  it('renders actual_size smaller document at true physical proportions rather than 100% fill', () => {
    // A5 content (148 x 210 mm) printed actual_size on A4 (210 x 297 mm) with 10mm margins
    const geom = resolvePreviewSheetGeometry(
      420,
      595,
      { ...basePdfConfig, scaling: 'actual_size' },
      undefined,
      {
        contentWidthMm: 148,
        contentHeightMm: 210,
        hasReliablePhysicalSize: true,
        capabilities: capsWithMargins,
      }
    );
    expect(geom.exceedsPrintableBounds).toBe(false);
    expect(geom.scalingReliable).toBe(true);
    expect(geom.drawBoxPct.widthPct).toBeCloseTo((148 / 210) * 100, 1);
    expect(geom.drawBoxPct.heightPct).toBeCloseTo((210 / 297) * 100, 1);
    expect(geom.hasReportedMargins).toBe(true);
    expect(geom.printableBoxPct.widthPct).toBeCloseTo((190 / 210) * 100, 1);
  });

  it('flags exceedsPrintableBounds when actual_size content overflows printable margins', () => {
    // Full A4 content (210 x 297 mm) printed actual_size on A4 with 10mm margins overflows 190x277 printable area
    const geom = resolvePreviewSheetGeometry(
      595,
      842,
      { ...basePdfConfig, scaling: 'actual_size' },
      undefined,
      {
        contentWidthMm: 210,
        contentHeightMm: 297,
        hasReliablePhysicalSize: true,
        capabilities: capsWithMargins,
      }
    );
    expect(geom.exceedsPrintableBounds).toBe(true);
    expect(geom.drawBoxPct.widthPct).toBeCloseTo(100, 1);

    // Shrink to fit reduces it proportionally inside the printable margins
    const shrunk = resolvePreviewSheetGeometry(
      595,
      842,
      { ...basePdfConfig, scaling: 'shrink_to_fit' },
      undefined,
      {
        contentWidthMm: 210,
        contentHeightMm: 297,
        hasReliablePhysicalSize: true,
        capabilities: capsWithMargins,
      }
    );
    expect(shrunk.exceedsPrintableBounds).toBe(false);
    expect(shrunk.drawBoxPct.widthPct).toBeCloseTo((190 / 210) * 100, 1);
  });

  it('keeps shrink_to_fit small document at 1:1 and shrinks oversized A3 document', () => {
    const smallShrunk = resolvePreviewSheetGeometry(
      420,
      595,
      { ...basePdfConfig, scaling: 'shrink_to_fit' },
      undefined,
      {
        contentWidthMm: 148,
        contentHeightMm: 210,
        hasReliablePhysicalSize: true,
        capabilities: capsWithMargins,
      }
    );
    expect(smallShrunk.drawBoxPct.widthPct).toBeCloseTo((148 / 210) * 100, 1);

    const largeShrunk = resolvePreviewSheetGeometry(
      842,
      1191,
      { ...basePdfConfig, scaling: 'shrink_to_fit' },
      undefined,
      {
        contentWidthMm: 297,
        contentHeightMm: 420,
        hasReliablePhysicalSize: true,
        capabilities: capsWithMargins,
      }
    );
    expect(largeShrunk.exceedsPrintableBounds).toBe(false);
    expect(largeShrunk.drawBoxPct.widthPct).toBeLessThan(95);
  });

  it('safely handles unreliable physical dimensions without claiming exact physical output', () => {
    const unreliable = resolvePreviewSheetGeometry(
      1200,
      900,
      { ...basePdfConfig, scaling: 'actual_size' },
      undefined,
      { hasReliablePhysicalSize: false, capabilities: capsWithMargins }
    );
    expect(unreliable.scalingReliable).toBe(false);
    expect(formatPreviewCaption(unreliable)).toContain('Physical size unavailable');

    const html = renderToStaticMarkup(
      React.createElement(PrintPreviewSurface, {
        blob: null,
        blobUrl: 'blob:http://localhost:3000/img-no-dpi',
        mimeType: 'image/jpeg',
        filename: 'whatsapp-photo.jpg',
        pageCount: 1,
        config: { ...basePdfConfig, scaling: 'actual_size' },
        capabilities: capsWithMargins,
        docPhysicalMeta: { hasReliablePhysicalSize: false },
        loading: false,
        error: null,
        onRetry: vi.fn(),
      })
    );
    expect(html).toContain('sf-preview-margin-guide');
    expect(html).toContain('Exact physical dimensions are unavailable');
    expect(html).toContain('Physical size unavailable');
    expect(html).not.toContain('<iframe');

    const reliable = resolvePreviewSheetGeometry(1200, 900, basePdfConfig, undefined, {
      hasReliablePhysicalSize: true,
      capabilities: capsWithMargins,
    });
    expect(formatPreviewCaption(reliable)).toBeNull();
  });
});
