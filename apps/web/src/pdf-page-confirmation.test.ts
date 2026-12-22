import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRender } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DocumentCopiesStepper } from '../app/s/[slug]/document-copies-stepper';
import { DocumentPreviewFooter } from '../app/s/[slug]/document-preview-footer';
import { StorefrontPreviewModals } from '../app/s/[slug]/storefront-preview-modals';

vi.mock('next/dynamic', async () => {
  const { DocumentPreviewModal } = await import('../app/s/[slug]/document-preview-modal');
  const { SmartPaperAdjustmentEditor } = await import(
    '../app/s/[slug]/smart-paper-adjustment-editor'
  );
  return {
    default: (loader: () => Promise<unknown>) => {
      const src = loader.toString();
      if (src.includes('document-preview-modal')) return DocumentPreviewModal;
      if (src.includes('smart-paper-adjustment-editor')) return SmartPaperAdjustmentEditor;
      return () => null;
    },
  };
});
import {
  getPageSelectionValidationError,
  reconcileDocumentConfigs,
  type UploadedDocInfo,
} from '../app/s/[slug]/document-print-workflow-helpers';
import { loadDraftConfigs, saveDraftConfigs } from './storefront-draft-storage';
import { resolveSelectedPageNumbers } from './print-preview-helpers';

const render = untypedRender as (el: React.ReactElement) => string;

describe('PDF page confirmation & preview controls', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, 'window', {
      value: {
        sessionStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => void store.set(k, v),
          removeItem: (k: string) => void store.delete(k),
        },
      },
      configurable: true,
      writable: true,
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it('defaults 1-page PDFs to all without Adjust/Pages, and defaults multi-page PDFs to all while rejecting empty input', () => {
    const singlePdf: UploadedDocInfo = {
      assetId: 'asset_single_pdf_1234',
      filename: 'one.pdf',
      mimeType: 'application/pdf',
      pageCount: 1,
    };
    const fivePdf: UploadedDocInfo = {
      assetId: 'asset_five_pdf_123456',
      filename: 'five.pdf',
      mimeType: 'application/pdf',
      pageCount: 5,
    };
    const [cfg1, cfg5] = reconcileDocumentConfigs([singlePdf, fivePdf], []);
    expect(cfg1!.pageSelection).toBe('all');
    expect(cfg5!.pageSelection).toBe('all');
    expect(getPageSelectionValidationError([cfg1!], { [cfg1!.assetId]: 1 })).toBeNull();
    expect(getPageSelectionValidationError([cfg5!], { [cfg5!.assetId]: 5 })).toBeNull();

    const emptyCfg5 = { ...cfg5!, pageSelection: '' };
    expect(getPageSelectionValidationError([emptyCfg5], { [cfg5!.assetId]: 5 })).toBe(
      'Select the pages you want to print.'
    );
    expect(resolveSelectedPageNumbers(emptyCfg5.pageSelection, 5).pages).toEqual([1, 2, 3, 4, 5]);

    const singleFooter = render(
      React.createElement(DocumentPreviewFooter, {
        config: cfg1!,
        pageCount: 1,
        isPdf: true,
        onAdjust: vi.fn(),
        onUpdateConfig: vi.fn(),
      })
    );
    expect(singleFooter).not.toContain('Edit Image');
    expect(singleFooter).not.toContain('Pages');

    const fiveFooter = render(
      React.createElement(DocumentPreviewFooter, {
        config: cfg5!,
        pageCount: 5,
        isPdf: true,
        onAdjust: vi.fn(),
        onUpdateConfig: vi.fn(),
      })
    );
    expect(fiveFooter).not.toContain('Edit Image');
    expect(fiveFooter).toContain('Pages');

    const defaultStepper = render(
      React.createElement(DocumentCopiesStepper, {
        config: cfg5!,
        isSinglePage: false,
        pageCount: 5,
        onUpdate: vi.fn(),
      })
    );
    expect(defaultStepper).toContain('value="All"');
    expect(defaultStepper).toContain('placeholder="All, 1, 1-5, 1,3,5"');
    expect(defaultStepper).not.toContain('role="alert"');

    const emptyStepper = render(
      React.createElement(DocumentCopiesStepper, {
        config: emptyCfg5,
        isSinglePage: false,
        pageCount: 5,
        onUpdate: vi.fn(),
      })
    );
    expect(emptyStepper).toContain('Select the pages you want to print.');
    expect(emptyStepper).toContain('role="alert"');

    const confirmed = { ...cfg5!, pageSelection: '1,3,5' };
    expect(getPageSelectionValidationError([confirmed], { [cfg5!.assetId]: 5 })).toBeNull();
    saveDraftConfigs('demo', 'sess_1', [cfg1!, confirmed]);
    expect(
      loadDraftConfigs('demo', 'sess_1').find((c) => c.assetId === cfg5!.assetId)?.pageSelection
    ).toBe('1,3,5');

    const modalHtml = render(
      React.createElement(StorefrontPreviewModals, {
        slug: 'demo',
        sessionId: 'sess_1',
        token: 'tok',
        docs: [singlePdf, fivePdf],
        configs: [cfg1!, confirmed],
        pageCounts: { [cfg1!.assetId]: 1, [cfg5!.assetId]: 5 },
        previewTarget: { doc: fivePdf, config: confirmed },
        onUpdateConfig: vi.fn(),
        sp: {
          editor: null,
          editorInitialLayout: undefined,
          smartPaperLayout: undefined,
          additions: [],

          uploadPhoto: vi.fn(),

          setPreviewAssetId: vi.fn(),
          openEditor: vi.fn(),
          closeEditor: vi.fn(),
          applyLayout: vi.fn(),
          addPhoto: vi.fn(),
        },
      })
    );
    expect(modalHtml).toContain('Pages');
    expect(modalHtml).not.toContain('>Edit Image<');
  });
});
