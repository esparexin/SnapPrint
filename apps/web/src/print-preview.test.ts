import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CustomPaperSizeSummary, DocumentPrintConfig } from '@snapprint/contracts';
import { PrintPreviewSurface } from '../app/components/print-preview-surface.js';
import { DocumentPreviewFooter } from '../app/s/[slug]/document-preview-footer.js';
import { DocumentPreviewModal } from '../app/s/[slug]/document-preview-modal.js';
import { DocumentPreviewHeader } from '../app/s/[slug]/document-preview-header.js';
import {
  findClosestVisiblePageIndex,
  isPdfAsset,
  resolvePaperPhysicalDimensions,
  resolvePreviewSheetGeometry,
  resolveSelectedPageNumbers,
} from './print-preview-helpers.js';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

const baseConfig: DocumentPrintConfig = {
  assetId: 'ast_1234567890abcdef',
  paperSize: 'A4',
  colorMode: 'black_and_white',
  sides: 'single_sided',
  orientation: 'portrait',
  scaling: 'fit_to_page',
  pageSelection: 'all',
  copies: 1,
};

describe('Print Preview Helpers & Controlled Surface', () => {
  it('identifies PDF assets by MIME type or extension', () => {
    expect(isPdfAsset('doc.bin', 'application/pdf')).toBe(true);
    expect(isPdfAsset('photo.jpg', 'image/jpeg')).toBe(false);
    expect(isPdfAsset('Report.PDF')).toBe(true);
    expect(isPdfAsset('scan.png')).toBe(false);
  });

  it('resolves physical dimensions for standard and custom paper sizes', () => {
    const custom: CustomPaperSizeSummary[] = [
      { id: 'cps_halfsheet', name: 'Half Sheet', width: 14, height: 21, unit: 'cm' },
      { id: 'cps_card', name: 'Photo Card', width: 4, height: 6, unit: 'in' },
    ];
    expect(resolvePaperPhysicalDimensions('A4').widthMm).toBe(210);
    expect(resolvePaperPhysicalDimensions('cps_halfsheet', custom).widthMm).toBe(140);
    expect(resolvePaperPhysicalDimensions('cps_card', custom).heightMm).toBeCloseTo(152.4, 1);
  });

  it('resolves selected page ranges and falls back safely on invalid ranges', () => {
    expect(resolveSelectedPageNumbers('all', 4)).toEqual({
      pages: [1, 2, 3, 4],
      isValid: true,
    });
    expect(resolveSelectedPageNumbers('2-3, 5', 6)).toEqual({
      pages: [2, 3, 5],
      isValid: true,
    });
    const invalid = resolveSelectedPageNumbers('1-10', 3);
    expect(invalid.isValid).toBe(false);
    expect(invalid.pages).toEqual([1, 2, 3]);
    expect(invalid.error).toContain('exceeds');
  });

  it('computes sheet geometry for orientation, auto mode, and B&W grayscale', () => {
    const bwPortrait = resolvePreviewSheetGeometry(600, 800, baseConfig);
    expect(bwPortrait.orientation).toBe('portrait');
    expect(bwPortrait.paperWidthMm).toBe(210);
    expect(bwPortrait.paperHeightMm).toBe(297);
    expect(bwPortrait.isGrayscale).toBe(true);

    const colorLandscape = resolvePreviewSheetGeometry(600, 800, {
      ...baseConfig,
      colorMode: 'color',
      orientation: 'landscape',
    });
    expect(colorLandscape.orientation).toBe('landscape');
    expect(colorLandscape.paperWidthMm).toBe(297);
    expect(colorLandscape.paperHeightMm).toBe(210);
    expect(colorLandscape.isGrayscale).toBe(false);

    const autoLandscape = resolvePreviewSheetGeometry(1600, 900, {
      ...baseConfig,
      orientation: 'auto',
    });
    expect(autoLandscape.orientation).toBe('landscape');
  });

  it('tracks closest visible page index during vertical scroll', () => {
    expect(findClosestVisiblePageIndex(0, 400, 100, [100, 520, 940])).toBe(0);
    expect(findClosestVisiblePageIndex(420, 400, 100, [100, 520, 940])).toBe(1);
    expect(findClosestVisiblePageIndex(860, 400, 100, [100, 520, 940])).toBe(2);
  });

  it('renders loading and retryable error states without iframes or new-tab links', () => {
    const loadingHtml = renderToStaticMarkup(
      React.createElement(PrintPreviewSurface, {
        blob: null,
        blobUrl: null,
        mimeType: null,
        filename: 'brochure.pdf',
        pageCount: 4,
        config: baseConfig,
        loading: true,
        error: null,
        onRetry: vi.fn(),
      })
    );
    expect(loadingHtml).toContain('Loading print preview...');
    expect(loadingHtml).not.toContain('<iframe');

    const errorHtml = renderToStaticMarkup(
      React.createElement(PrintPreviewSurface, {
        blob: null,
        blobUrl: null,
        mimeType: null,
        filename: 'brochure.pdf',
        pageCount: 4,
        config: baseConfig,
        loading: false,
        error: 'Network failed',
        onRetry: vi.fn(),
      })
    );
    expect(errorHtml).toContain('role="alert"');
    expect(errorHtml).toContain('Retry Preview');
    expect(errorHtml).not.toContain('Open document in new tab');
    expect(errorHtml).not.toContain('Open PDF in new tab');
  });

  it('renders B&W grayscale and Colour image preview in framed paper sheet without print/download actions', () => {
    const bwHtml = renderToStaticMarkup(
      React.createElement(PrintPreviewSurface, {
        blob: null,
        blobUrl: 'blob:http://localhost:3000/img-1',
        mimeType: 'image/jpeg',
        filename: 'photo.jpg',
        pageCount: 1,
        config: baseConfig,
        loading: false,
        error: null,
        onRetry: vi.fn(),
      })
    );
    expect(bwHtml).toContain('grayscale(100%)');
    expect(bwHtml).not.toContain('sf-preview-toolbar');
    expect(bwHtml).not.toContain('Page 1 of 1');
    expect(bwHtml).not.toContain('Visual Print Preview approximates');
    expect(bwHtml).not.toContain('<iframe');
    expect(bwHtml).not.toContain('Open PDF in new tab');

    const colorHtml = renderToStaticMarkup(
      React.createElement(PrintPreviewSurface, {
        blob: null,
        blobUrl: 'blob:http://localhost:3000/img-1',
        mimeType: 'image/jpeg',
        filename: 'photo.jpg',
        pageCount: 1,
        config: { ...baseConfig, colorMode: 'color', orientation: 'landscape' },
        loading: false,
        error: null,
        onRetry: vi.fn(),
      })
    );
    expect(colorHtml).toContain('filter:none');
    expect(colorHtml).toContain('aspect-ratio:297 / 210');
    expect(colorHtml).not.toContain('Visual Print Preview approximates');
  });

  it('offers Edit Image only for supported image previews', () => {
    const preview = (filename: string, mimeType: string) =>
      renderToStaticMarkup(
        React.createElement(DocumentPreviewModal, {
          slug: 'demo',
          sessionId: 'sess_1',
          token: 'tok',
          filename,
          mimeType,
          config: baseConfig,
          pageCount: 1,
          onClose: vi.fn(),
          onAdjust: vi.fn(),
        })
      );
    expect(preview('photo.jpg', 'image/jpeg')).toContain('>Edit Image<');
    expect(preview('photo.svg', 'image/svg+xml')).not.toContain('>Edit Image<');
  });

  it('renders single Close action without duplicate page count in header and compact page/nav summary in footer', () => {
    const headerHtml = renderToStaticMarkup(
      React.createElement(DocumentPreviewHeader, {
        filename: 'syllabus.pdf',
        config: { ...baseConfig, colorMode: 'color', sides: 'double_sided' },
        pageCount: 5,
        onClose: vi.fn(),
      })
    );
    expect(headerHtml).toContain('Print Preview: syllabus.pdf');
    expect(headerHtml).toContain('A4 · Portrait · Colour · Duplex');
    expect(headerHtml).not.toContain('5 Pages');
    expect(headerHtml).toContain('aria-label="Close"');

    const singleFooterHtml = renderToStaticMarkup(
      React.createElement(DocumentPreviewFooter, {
        config: { ...baseConfig, pageSelection: 'all', copies: 1 },
        pageCount: 1,
        onAdjust: vi.fn(),
      })
    );
    expect(singleFooterHtml).toContain('Page 1 of 1');
    expect(singleFooterHtml).toContain('Copies: 1');
    expect(singleFooterHtml).toContain('Edit Image');
    expect(singleFooterHtml).not.toContain('Previous page');

    const footerHtml = renderToStaticMarkup(
      React.createElement(DocumentPreviewFooter, {
        config: { ...baseConfig, pageSelection: '2-4', copies: 3 },
        pageCount: 5,
        isPdf: true,
        onJumpToPage: vi.fn(),
      })
    );
    expect(footerHtml).toContain('Page 1 of 3 (Source p.2)');
    expect(footerHtml).toContain('Copies: 3');
    expect(footerHtml).toContain('aria-label="Previous page"');
    expect(footerHtml).toContain('aria-label="Next page"');
    expect(footerHtml).not.toContain('Close Preview');
  });
});
