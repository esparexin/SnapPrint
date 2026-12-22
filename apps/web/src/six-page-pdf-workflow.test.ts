import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DocumentPrintConfig, StudioPublicCapabilities } from '@snapprint/contracts';
import {
  calculateOrderQuote,
  createPrintJobsForOrder,
  DEFAULT_DOCUMENT_PRINT_RATES,
  validateExplicitPageRange,
  type PrinterRoutingCandidate,
} from '@snapprint/domain';
import { DocumentCopiesStepper } from '../app/s/[slug]/document-copies-stepper.js';
import {
  createDefaultConfig,
  getPageSelectionValidationError,
  normalizePageSelectionInput,
  reconcileDocumentConfigs,
  type UploadedDocInfo,
} from '../app/s/[slug]/document-print-workflow-helpers.js';
import type { UploadItem } from '../app/s/[slug]/photo-item-card.js';
import { deriveStorefrontWorkflowState } from '../app/s/[slug]/storefront-workflow-state.js';
import { resolvePreviewSheetGroups, resolveSelectedPageNumbers } from './print-preview-helpers.js';
import { loadDraftConfigs, saveDraftConfigs } from './storefront-draft-storage.js';

const render = untypedRenderToStaticMarkup as (el: React.ReactElement) => string;

const caps: StudioPublicCapabilities = {
  supportedPaperSizes: ['A4'],
  supportsColor: true,
  supportsBlackAndWhite: true,
  supportsDuplex: true,
  supportedDuplexSizes: ['A4'],
  supportsAdvancedScaling: true,
  supportedScalings: ['fit_to_page'],
};

const sixPagePdf: UploadedDocInfo = {
  assetId: 'asset_six_page_pdf_01',
  filename: 'contract-6p.pdf',
  mimeType: 'application/pdf',
  pageCount: 6,
};

const pdfItem: UploadItem = {
  id: sixPagePdf.assetId,
  file: new File(['%PDF'], sixPagePdf.filename, { type: 'application/pdf' }),
  mimeType: 'application/pdf',
  previewUrl: '',
  status: 'completed',
  assetId: sixPagePdf.assetId,
  pageCount: 6,
};

const printer: PrinterRoutingCandidate = {
  id: 'prn_1',
  name: 'Main Laser',
  role: 'primary',
  isColorSupported: true,
  printMode: 'both',
  isEnabled: true,
  isOsInstalled: true,
  supportedPaperSizes: ['A4'],
  status: 'online',
  duplexSupport: 'supported',
  supportedDuplexSizes: ['A4'],
};

const routePageRange = (items: Parameters<typeof createPrintJobsForOrder>[0]['items']) =>
  createPrintJobsForOrder({ orderId: 'ord_1234567890123456', studioId: 'std_1', items }, [printer]);

describe('Six-Page PDF Storefront Workflow', () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, 'window', {
      value: {
        sessionStorage: {
          get length() {
            return store.size;
          },
          key: (i: number) => Array.from(store.keys())[i] ?? null,
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => void store.set(k, v),
          removeItem: (k: string) => void store.delete(k),
          clear: () => void store.clear(),
        },
      },
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'window', {
      value: originalWindow,
      configurable: true,
      writable: true,
    });
    vi.restoreAllMocks();
  });

  it('defaults 6-page PDF to All, enables Preview, and computes 6-page quote and print job', () => {
    const cfg = createDefaultConfig(sixPagePdf.assetId, caps, sixPagePdf);
    expect(cfg.pageSelection).toBe('all');
    expect(normalizePageSelectionInput('All')).toBe('all');

    const html = render(
      React.createElement(DocumentCopiesStepper, {
        config: cfg,
        isSinglePage: false,
        pageCount: 6,
        onUpdate: vi.fn(),
      })
    );
    expect(html).toContain('value="All"');
    expect(html).not.toContain('role="alert"');

    const wf = deriveStorefrontWorkflowState({
      items: [pdfItem],
      docs: [sixPagePdf],
      activeConfigs: [cfg],
      pageCounts: { [sixPagePdf.assetId]: 6 },
      capabilities: caps,
      requestedStage: 'configure',
      requestedAssetId: sixPagePdf.assetId,
    });
    expect(wf.canOpenPreview).toBe(true);
    expect(wf.nextActionLabel).toBe('Print Preview');

    expect(resolveSelectedPageNumbers(cfg.pageSelection, 6)).toEqual({
      pages: [1, 2, 3, 4, 5, 6],
      isValid: true,
    });
    const quote = calculateOrderQuote({
      items: [{ config: cfg, filename: sixPagePdf.filename, documentPageCount: 6 }],
      rates: DEFAULT_DOCUMENT_PRINT_RATES,
    });
    expect(quote.items[0]!.selectedPagesCount).toBe(6);
    expect(quote.totalSheets).toBe(6);

    const routed = routePageRange(quote.items);
    expect(routed.success).toBe(true);
    expect(routed.jobs[0]!.pageRange).toBeUndefined();
  });

  it('supports 1, 1-3 (with N-up), and 1,3,5 (with duplex) across preview, pricing, and print job', () => {
    const base = createDefaultConfig(sixPagePdf.assetId, caps, sixPagePdf);

    const oneCfg: DocumentPrintConfig = { ...base, pageSelection: '1' };
    expect(resolveSelectedPageNumbers(oneCfg.pageSelection, 6).pages).toEqual([1]);
    const oneQuote = calculateOrderQuote({
      items: [{ config: oneCfg, filename: sixPagePdf.filename, documentPageCount: 6 }],
      rates: DEFAULT_DOCUMENT_PRINT_RATES,
    });
    expect(oneQuote.items[0]!.selectedPagesCount).toBe(1);
    expect(oneQuote.totalSheets).toBe(1);
    expect(routePageRange(oneQuote.items).jobs[0]!.pageRange).toBe('1');

    const rangeCfg: DocumentPrintConfig = { ...base, pageSelection: '1-3', pagesPerSheet: 2 };
    const nupPreview = resolvePreviewSheetGroups(true, rangeCfg, 6);
    expect(nupPreview.pages).toEqual([1, 2, 3]);
    expect(nupPreview.sheetGroups).toEqual([[1, 2], [3]]);
    const rangeQuote = calculateOrderQuote({
      items: [{ config: rangeCfg, filename: sixPagePdf.filename, documentPageCount: 6 }],
      rates: DEFAULT_DOCUMENT_PRINT_RATES,
    });
    expect(rangeQuote.items[0]!.selectedPagesCount).toBe(3);
    expect(rangeQuote.totalSheets).toBe(2);
    expect(routePageRange(rangeQuote.items).jobs[0]!.pageRange).toBe('1-3');

    const listCfg: DocumentPrintConfig = { ...base, pageSelection: '1,3,5', sides: 'double_sided' };
    expect(resolveSelectedPageNumbers(listCfg.pageSelection, 6).pages).toEqual([1, 3, 5]);
    const listQuote = calculateOrderQuote({
      items: [{ config: listCfg, filename: sixPagePdf.filename, documentPageCount: 6 }],
      rates: DEFAULT_DOCUMENT_PRINT_RATES,
    });
    expect(listQuote.items[0]!.selectedPagesCount).toBe(3);
    expect(listQuote.totalSheets).toBe(2);
    expect(listQuote.totalAmountMinor).toBe(500);
    expect(routePageRange(listQuote.items).jobs[0]!.pageRange).toBe('1,3,5');
  });

  it('rejects empty and invalid selections in UI and domain, and preserves user draft on refresh', () => {
    const base = createDefaultConfig(sixPagePdf.assetId, caps, sixPagePdf);

    for (const bad of ['', '1-8', 'abc']) {
      const badCfg = { ...base, pageSelection: bad };
      const html = render(
        React.createElement(DocumentCopiesStepper, {
          config: badCfg,
          isSinglePage: false,
          pageCount: 6,
          onUpdate: vi.fn(),
        })
      );
      expect(html).toContain('role="alert"');
      expect(html).toContain('aria-invalid="true"');
      expect(getPageSelectionValidationError([badCfg], { [sixPagePdf.assetId]: 6 })).toBeTruthy();
      expect(validateExplicitPageRange(bad, 6).valid).toBe(false);
      expect(reconcileDocumentConfigs([sixPagePdf], [badCfg], caps)[0]!.pageSelection).toBe(bad);
      expect(
        deriveStorefrontWorkflowState({
          items: [pdfItem],
          docs: [sixPagePdf],
          activeConfigs: [badCfg],
          pageCounts: { [sixPagePdf.assetId]: 6 },
          capabilities: caps,
          requestedStage: 'configure',
          requestedAssetId: sixPagePdf.assetId,
        }).canOpenPreview
      ).toBe(false);
    }

    const saved: DocumentPrintConfig = {
      ...base,
      pageSelection: '1,3,5',
      colorMode: 'color',
      copies: 2,
    };
    saveDraftConfigs('demo-shop', 'sess_6p', [saved]);
    const restored = reconcileDocumentConfigs(
      [sixPagePdf],
      loadDraftConfigs('demo-shop', 'sess_6p'),
      caps
    );
    expect(restored[0]!.pageSelection).toBe('1,3,5');
    expect(restored[0]!.colorMode).toBe('color');
    expect(restored[0]!.copies).toBe(2);
  });
});
