import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { DocumentPrintConfig, StudioPublicCapabilities } from '@snapprint/contracts';
import {
  createDefaultConfig,
  UploadedDocInfo,
} from '../app/s/[slug]/document-print-workflow-helpers.js';
import type { UploadItem } from '../app/s/[slug]/photo-item-card.js';
import { StorefrontPreviewModals } from '../app/s/[slug]/storefront-preview-modals.js';
import { StorefrontStageViews } from '../app/s/[slug]/storefront-stage-views.js';
import {
  deriveStorefrontWorkflowState,
  type DerivedWorkflowState,
  type StorefrontStage,
} from '../app/s/[slug]/storefront-workflow-state.js';

const render = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

const fullCaps: StudioPublicCapabilities = {
  supportedPaperSizes: ['A4', 'A3'],
  supportsColor: true,
  supportsBlackAndWhite: true,
  supportsDuplex: true,
  supportedDuplexSizes: ['A4'],
  supportsAdvancedScaling: true,
  supportedScalings: ['fit_to_page', 'shrink_to_fit', 'actual_size'],
};

const singleCaps: StudioPublicCapabilities = {
  supportedPaperSizes: ['A4'],
  supportsColor: false,
  supportsBlackAndWhite: true,
  supportsDuplex: false,
  supportedDuplexSizes: [],
  supportsAdvancedScaling: false,
};

const makeItem = (doc: UploadedDocInfo): UploadItem => ({
  id: doc.assetId,
  file: new File(['data'], doc.filename, { type: doc.mimeType ?? 'application/pdf' }),
  mimeType: doc.mimeType as UploadItem['mimeType'],
  previewUrl: doc.previewUrl ?? '',
  status: 'completed',
  assetId: doc.assetId,
  pageCount: doc.pageCount,
});

const imgDoc: UploadedDocInfo = {
  assetId: 'asset_img_1234567890',
  filename: 'portrait.jpg',
  mimeType: 'image/jpeg',
  pageCount: 1,
  previewUrl: 'blob:img-1',
};
const pdfSingleDoc: UploadedDocInfo = {
  assetId: 'asset_pdf1_123456789',
  filename: 'ticket.pdf',
  mimeType: 'application/pdf',
  pageCount: 1,
};
const pdfMultiDoc: UploadedDocInfo = {
  assetId: 'asset_pdfm_123456789',
  filename: 'notes.pdf',
  mimeType: 'application/pdf',
  pageCount: 5,
};

const noopActions = {
  onSelectItem: vi.fn(),
  onEditItemInConfigure: vi.fn(),
  onContinue: vi.fn(),
  onRemoveAsset: vi.fn(),
  onRetryUpload: vi.fn(),
  onCancelUpload: vi.fn(),
  onDeletePendingItem: vi.fn(),
  onUpdateConfig: vi.fn(),
  onEditImage: vi.fn(),
  onOrderSubmitted: vi.fn(),
};

const derive = (
  docs: UploadedDocInfo[],
  activeConfigs: DocumentPrintConfig[],
  capabilities: StudioPublicCapabilities,
  requestedStage: StorefrontStage | null
) =>
  deriveStorefrontWorkflowState({
    items: docs.map(makeItem),
    docs,
    activeConfigs,
    pageCounts: Object.fromEntries(docs.map((d) => [d.assetId, d.pageCount])),
    capabilities,
    requestedStage,
    requestedAssetId: null,
  });

const renderStage = (
  docs: UploadedDocInfo[],
  configs: DocumentPrintConfig[],
  capabilities: StudioPublicCapabilities,
  workflow: DerivedWorkflowState
) =>
  render(
    React.createElement(StorefrontStageViews, {
      slug: 'demo',
      sessionId: 'sess_1',
      token: 'tok_1',
      docs,
      items: docs.map(makeItem),
      activeConfigs: configs,
      pageCounts: Object.fromEntries(docs.map((d) => [d.assetId, d.pageCount])),
      removingKeys: [],
      capabilities,
      workflow,
      actions: noopActions,
    })
  );

describe('Phase 3: Adaptive Storefront Navigation', () => {
  it('routes single image to configure without page selection and exposes Edit Image + Preview CTA', () => {
    const cfg = createDefaultConfig(imgDoc.assetId, fullCaps, imgDoc);
    const workflow = derive([imgDoc], [cfg], fullCaps, 'configure');
    expect(workflow.stage).toBe('configure');
    expect(workflow.canOpenPreview).toBe(true);
    expect(workflow.nextActionLabel).toBe('Print Preview');
    expect(workflow.activeItemState?.applicableSettings).toMatchObject({
      showPageSelection: false,
      showColor: true,
      showPaperSize: true,
      showOrientation: true,
      showScaling: true,
      hasMoreOptions: true,
    });
    const html = renderStage([imgDoc], [cfg], fullCaps, workflow);
    expect(html).toContain('sf-configure--fullscreen');
    expect(html).toContain('Edit Image');
    expect(html).toContain('More Print Options');
    expect(html).toContain('sf-sticky-bar');
    expect(html).toContain('Print Preview');
    expect(html).not.toContain('>Back<');
    expect(html).not.toContain('Files (1)');
    expect(html).not.toContain('Add Files');
    expect(html).not.toContain('1 (Single page)');
  });

  it('auto-skips single-option print settings and hides image editing for single-page PDF', () => {
    const cfg = createDefaultConfig(pdfSingleDoc.assetId, singleCaps, pdfSingleDoc);
    const workflow = derive([pdfSingleDoc], [cfg], singleCaps, 'configure');
    expect(workflow.activeItemState?.isComplete).toBe(true);
    expect(workflow.activeItemState?.applicableSettings).toMatchObject({
      showPageSelection: false,
      showColor: false,
      showPaperSize: false,
      showOrientation: true,
      showScaling: false,
      hasMoreOptions: false,
    });
    const html = renderStage([pdfSingleDoc], [cfg], singleCaps, workflow);
    expect(html).not.toContain('Edit Image');
    expect(html).not.toContain('aria-label="Paper Size"');
    expect(html).not.toContain('More Print Options');
    expect(html).not.toContain('1 (Single page)');
  });

  it('defaults multi-page PDF to all for Preview and blocks when cleared or invalid', () => {
    const defaultCfg = createDefaultConfig(pdfMultiDoc.assetId, fullCaps, pdfMultiDoc);
    expect(defaultCfg.pageSelection).toBe('all');
    const readyDefault = derive([pdfMultiDoc], [defaultCfg], fullCaps, 'configure');
    expect(readyDefault.canOpenPreview).toBe(true);
    expect(readyDefault.canContinueFromStage).toBe(true);
    expect(readyDefault.nextActionLabel).toBe('Print Preview');

    const blocked = derive(
      [pdfMultiDoc],
      [{ ...defaultCfg, pageSelection: '' }],
      fullCaps,
      'preview'
    );
    expect(blocked.stage).toBe('configure');
    expect(blocked.canOpenPreview).toBe(false);
    expect(blocked.canContinueFromStage).toBe(false);
    expect(blocked.nextActionLabel).toBe('Continue');

    const readyRange = derive(
      [pdfMultiDoc],
      [{ ...defaultCfg, pageSelection: '1-3' }],
      fullCaps,
      'configure'
    );
    expect(readyRange.canOpenPreview).toBe(true);
    expect(readyRange.canContinueFromStage).toBe(true);
    expect(readyRange.nextActionLabel).toBe('Print Preview');
  });

  it('renders a confirmation dialog before removing an uploaded file', () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    const el = StorefrontPreviewModals({
      slug: 'demo',
      sessionId: 'sess_1',
      token: 'tok_1',
      docs: [imgDoc],
      configs: [],
      pageCounts: { [imgDoc.assetId]: 1 },
      previewTarget: null,
      removeConfirmation: {
        filename: imgDoc.filename,
        isPending: false,
        onConfirm,
        onClose,
      },
      sp: {
        editor: null,
        editorInitialLayout: undefined,
        smartPaperLayout: undefined,
        additions: [],
        openEditor: vi.fn(),
        closeEditor: vi.fn(),
        uploadPhoto: vi.fn(),
        addPhoto: vi.fn(),
        setPreviewAssetId: vi.fn(),
        applyLayout: vi.fn(),
      },
    }) as React.ReactElement<{
      title: string;
      message: string;
      variant: string;
      confirmLabel: string;
      onConfirm: () => void;
      onClose: () => void;
    }>;
    expect(el.props.title).toBe('Remove file?');
    expect(el.props.message).toContain(imgDoc.filename);
    expect(el.props.variant).toBe('danger');
    expect(el.props.confirmLabel).toBe('Remove');
    expect(el.props.onConfirm).toBe(onConfirm);
    expect(el.props.onClose).toBe(onClose);
  });
});
