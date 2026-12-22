import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRender } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { SmartPaperLayout } from '@snapprint/contracts';
import { validateSmartPaperLayout } from '@snapprint/domain';
import { PrintPreviewSurface } from '../app/components/print-preview-surface';
import { DocumentPreviewFooter } from '../app/s/[slug]/document-preview-footer';
import {
  reconcileDocumentConfigs,
  type UploadedDocInfo,
} from '../app/s/[slug]/document-print-workflow-helpers';
import { makeCompletedUploadPatch } from '../app/s/[slug]/document-upload-helpers';
import { PhotoItemCard } from '../app/s/[slug]/photo-item-card';
import { StorefrontPreviewModals } from '../app/s/[slug]/storefront-preview-modals';
import { resolveSelectedPageNumbers } from './print-preview-helpers';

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

const render = untypedRender as (el: React.ReactElement) => string;

describe('Generic MIME PDF classification & page confirmation', () => {
  it('classifies application/octet-stream PDFs as documents, opens confirmation in footer, and rejects PDF Smart Paper layouts', () => {
    const patch = makeCompletedUploadPatch({
      assetId: 'asset_oct_pdf_123456',
      studioId: 'std_1',
      sessionId: 'sess_1',
      originalFilename: 'generic.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 1024,
      pageCount: 3,
      storageKey: 'studios/std_1/sess_1/asset_oct_pdf_123456/generic.pdf',
      createdAt: new Date().toISOString(),
    });
    expect(patch.mimeType).toBe('application/pdf');

    const cardHtml = render(
      React.createElement(PhotoItemCard, {
        item: {
          id: 'u1',
          file: new File(['%PDF'], 'generic.pdf', { type: 'application/octet-stream' }),
          previewUrl: 'blob:x',
          status: 'completed',
          ...patch,
        },
        onRetry: vi.fn(),
        onCancel: vi.fn(),
        onDelete: vi.fn(),
      })
    );
    expect(cardHtml).toContain('sf-upload-thumb-pdf');
    expect(cardHtml).not.toContain('<img');

    const pdfDoc: UploadedDocInfo = {
      assetId: 'asset_oct_pdf_123456',
      filename: 'generic.pdf',
      mimeType: 'application/octet-stream',
      pageCount: 3,
    };
    const [cfg] = reconcileDocumentConfigs([pdfDoc], []);
    expect(cfg!.pageSelection).toBe('all');

    const emptyCfg = { ...cfg!, pageSelection: '' };
    const sel = resolveSelectedPageNumbers(emptyCfg.pageSelection, 3);
    expect(sel.isValid).toBe(false);
    expect(sel.isUnconfirmed).toBe(true);
    expect(sel.pages).toEqual([1, 2, 3]);

    const previewHtml = render(
      React.createElement(PrintPreviewSurface, {
        blob: null,
        blobUrl: 'blob:http://localhost/pdf',
        mimeType: 'application/octet-stream',
        filename: 'generic.pdf',
        pageCount: 3,
        config: emptyCfg,
        loading: false,
        error: null,
        onRetry: vi.fn(),
      })
    );
    expect(previewHtml).toContain('Confirm which pages to print');

    const modalHtml = render(
      React.createElement(StorefrontPreviewModals, {
        slug: 'demo',
        sessionId: 'sess_1',
        token: 'tok',
        docs: [pdfDoc],
        configs: [emptyCfg],
        pageCounts: { [pdfDoc.assetId]: 3 },
        previewTarget: { doc: pdfDoc, config: emptyCfg },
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
    expect(modalHtml).not.toContain('>Edit Image<');
    expect(modalHtml).toContain('sf-preview-pages-form');

    const staleLayout: SmartPaperLayout = {
      version: 1,
      paperSize: 'A4',
      paperWidthMm: 210,
      paperHeightMm: 297,
      colorMode: 'black_and_white',
      sides: 'single_sided',
      copies: 1,
      sources: [{ assetId: pdfDoc.assetId, pageSelection: '1', copies: 1 }],
      placements: [
        {
          assetId: pdfDoc.assetId,
          pageNumber: 1,
          sourceCopyNumber: 1,
          sheetNumber: 1,
          side: 'front',
          xMm: 0,
          yMm: 0,
          widthMm: 90,
          heightMm: 60,
          rotationDegrees: 0,
        },
      ],
    };
    const validation = validateSmartPaperLayout(
      staleLayout,
      new Map([[pdfDoc.assetId, 3]]),
      new Map([[pdfDoc.assetId, 'document']])
    );
    expect(validation.valid).toBe(false);

    const footerHtml = render(
      React.createElement(DocumentPreviewFooter, {
        config: { ...cfg!, pageSelection: '1-2' },
        pageCount: 3,
        isPdf: true,
        onUpdateConfig: vi.fn(),
      })
    );
    expect(footerHtml).not.toContain('sf-preview-pages-form');
  });
});
