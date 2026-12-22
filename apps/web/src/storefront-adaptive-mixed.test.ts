import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { SmartPaperLayout, StudioPublicCapabilities } from '@snapprint/contracts';
import {
  createDefaultConfig,
  UploadedDocInfo,
} from '../app/s/[slug]/document-print-workflow-helpers.js';
import type { UploadItem } from '../app/s/[slug]/photo-item-card.js';
import { StorefrontStageViews } from '../app/s/[slug]/storefront-stage-views.js';
import { StorefrontStepHeader } from '../app/s/[slug]/storefront-step-header.js';
import { deriveStorefrontWorkflowState } from '../app/s/[slug]/storefront-workflow-state.js';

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
const pdfMultiDoc: UploadedDocInfo = {
  assetId: 'asset_pdfm_123456789',
  filename: 'notes.pdf',
  mimeType: 'application/pdf',
  pageCount: 5,
};

const mockStageActions = () => ({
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
});

describe('Phase 3: Mixed Orders, Preview Stage & Stepper Header', () => {
  it('handles mixed image + multi-page PDF orders and Smart Paper membership cleanly', () => {
    const imgCfg = createDefaultConfig(imgDoc.assetId, fullCaps, imgDoc);
    const pdfCfg = {
      ...createDefaultConfig(pdfMultiDoc.assetId, fullCaps, pdfMultiDoc),
      pageSelection: '',
    };
    const layout: SmartPaperLayout = {
      version: 1,
      paperSize: 'A4',
      paperWidthMm: 210,
      paperHeightMm: 297,
      colorMode: 'black_and_white',
      sides: 'single_sided',
      copies: 1,
      sources: [{ assetId: imgDoc.assetId, pageSelection: 'all', copies: 1 }],
      placements: [
        {
          assetId: imgDoc.assetId,
          pageNumber: 1,
          sourceCopyNumber: 1,
          sheetNumber: 1,
          side: 'front',
          xMm: 10,
          yMm: 10,
          widthMm: 100,
          heightMm: 150,
          rotationDegrees: 0,
        },
      ],
    };
    const docs = [imgDoc, pdfMultiDoc];
    const pageCounts = { [imgDoc.assetId]: 1, [pdfMultiDoc.assetId]: 5 };

    const mixed = deriveStorefrontWorkflowState({
      items: docs.map(makeItem),
      docs,
      activeConfigs: [imgCfg, pdfCfg],
      pageCounts,
      capabilities: fullCaps,
      smartPaperLayout: layout,
      requestedStage: 'configure',
      requestedAssetId: imgDoc.assetId,
    });
    expect(mixed.activeItemState?.isSmartPaperMember).toBe(true);
    expect(mixed.activeItemState?.applicableSettings.showOrientation).toBe(false);
    expect(mixed.nextIncompleteAssetId).toBe(pdfMultiDoc.assetId);
    expect(mixed.nextActionLabel).toBe('Continue');

    const smartPaperConfigureHtml = render(
      React.createElement(StorefrontStageViews, {
        slug: 'demo',
        sessionId: 'sess_1',
        token: 'tok_1',
        docs,
        items: docs.map(makeItem),
        activeConfigs: [imgCfg, pdfCfg],
        pageCounts,
        removingKeys: [],
        capabilities: fullCaps,
        smartPaperLayout: layout,
        workflow: mixed,
        actions: mockStageActions(),
      })
    );
    expect(smartPaperConfigureHtml).toContain('Custom Smart Paper layout');
    expect(smartPaperConfigureHtml).toContain(`aria-label="Edit Image ${imgDoc.filename}"`);
    expect(smartPaperConfigureHtml).toContain(`aria-label="Remove ${imgDoc.filename}"`);
    expect(smartPaperConfigureHtml).not.toContain(`Close ${imgDoc.filename}`);
    expect(smartPaperConfigureHtml).not.toContain('>Edit Image<');
    expect(smartPaperConfigureHtml).not.toContain('>Remove<');
    expect(smartPaperConfigureHtml).not.toContain('>Back<');

    const configureStepHeaderHtml = render(
      React.createElement(StorefrontStepHeader, {
        currentStage: mixed.stage,
        stages: mixed.stages,
        showBack: true,
        onBack: vi.fn(),
      })
    );
    expect(configureStepHeaderHtml).toContain('Step 2 of 4 · Configure');
    expect(configureStepHeaderHtml).toContain('aria-label="Back"');
    expect(configureStepHeaderHtml).toContain('>Back<');
    expect(configureStepHeaderHtml).not.toContain('✕');
    expect(smartPaperConfigureHtml).not.toContain('sf-file-chip-list');
    expect(smartPaperConfigureHtml).not.toContain('placeholder="all, 1, 1-5, 1,3,5"');

    const collapsedList = deriveStorefrontWorkflowState({
      items: docs.map(makeItem),
      docs,
      activeConfigs: [imgCfg, pdfCfg],
      pageCounts,
      capabilities: fullCaps,
      smartPaperLayout: layout,
      requestedStage: 'configure',
      requestedAssetId: imgDoc.assetId,
      configureExpanded: false,
    });
    const listOnlyHtml = render(
      React.createElement(StorefrontStageViews, {
        slug: 'demo',
        sessionId: 'sess_1',
        token: 'tok_1',
        docs,
        items: docs.map(makeItem),
        activeConfigs: [imgCfg, pdfCfg],
        pageCounts,
        removingKeys: [],
        capabilities: fullCaps,
        smartPaperLayout: layout,
        workflow: collapsedList,
        actions: mockStageActions(),
      })
    );
    expect(listOnlyHtml).toContain('Files (2)');
    expect(listOnlyHtml).toContain('sf-file-chip-list');
    expect(listOnlyHtml).not.toContain('sf-configure--fullscreen');
    expect(listOnlyHtml).not.toContain('Print Type');

    const readyConfigs = [imgCfg, { ...pdfCfg, pageSelection: '1,3,5' }];
    const ready = deriveStorefrontWorkflowState({
      items: docs.map(makeItem),
      docs,
      activeConfigs: readyConfigs,
      pageCounts,
      capabilities: fullCaps,
      smartPaperLayout: layout,
      requestedStage: 'preview',
      requestedAssetId: pdfMultiDoc.assetId,
    });
    expect(ready.stage).toBe('preview');
    expect(ready.backStage).toBe('configure');
    expect(ready.nextActionLabel).toBe('Order Details');

    const previewHtml = render(
      React.createElement(StorefrontStageViews, {
        slug: 'demo',
        sessionId: 'sess_1',
        token: 'tok_1',
        docs,
        items: docs.map(makeItem),
        activeConfigs: readyConfigs,
        pageCounts,
        removingKeys: [],
        capabilities: fullCaps,
        smartPaperLayout: layout,
        workflow: ready,
        actions: mockStageActions(),
      })
    );
    expect(previewHtml).toContain('role="tablist"');
    expect(previewHtml).toContain('portra….jpg');
    expect(previewHtml).toContain('notes.pdf');
    expect(previewHtml).toContain('sf-sticky-bar');
    expect(previewHtml).not.toContain('>Back<');
    expect(previewHtml).toContain('Order Details');
  });

  it('renders compact step progress without step boxes and shows Back button on Print Preview and Order', () => {
    const workflow = deriveStorefrontWorkflowState({
      items: [makeItem(imgDoc)],
      docs: [imgDoc],
      activeConfigs: [createDefaultConfig(imgDoc.assetId, fullCaps, imgDoc)],
      pageCounts: { [imgDoc.assetId]: 1 },
      capabilities: fullCaps,
      requestedStage: 'order',
      requestedAssetId: null,
    });
    const headerHtml = render(
      React.createElement(StorefrontStepHeader, {
        currentStage: workflow.stage,
        stages: workflow.stages,
        showBack: workflow.canGoBack,
        onBack: vi.fn(),
      })
    );
    expect(headerHtml).toContain('Step 4 of 4 · Order');
    expect(headerHtml).toContain('aria-current="step"');
    expect(headerHtml).toContain('aria-label="Back"');
    expect(headerHtml).toContain('>Back<');
    expect(headerHtml).not.toContain('✕');
    expect(headerHtml).not.toContain('sf-stage-list');
    expect(headerHtml).not.toContain('sf-stage-pill');
  });
});
