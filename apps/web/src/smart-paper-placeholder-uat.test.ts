import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { OrderRecord, SmartPaperLayout } from '@snapprint/contracts';
import { planAddDocumentsToLayout } from '@snapprint/domain';
import { SmartPaperOrderSummary } from '../app/components/smart-paper-order-summary';
import { OrderItemsBreakdown } from '../app/s/[slug]/order-items-breakdown';
import {
  SmartPaperAddButton,
  SmartPaperInCanvasAddBox,
} from '../app/s/[slug]/smart-paper-canvas-add';
import { deriveInitialAdjustmentSeed } from '../app/s/[slug]/smart-paper-layout-builder';
import { computeEditorFaceView } from '../app/s/[slug]/smart-paper-sheet-labels';
import { SmartPaperEditorActions } from '../app/s/[slug]/smart-paper-editor-actions';
import { SmartPaperPlacementEditor } from '../app/s/[slug]/smart-paper-placement-editor';

const render = untypedRenderToStaticMarkup as (el: React.ReactElement) => string;

const twoPhotoLayout: SmartPaperLayout = {
  version: 1,
  paperSize: 'A4',
  paperWidthMm: 210,
  paperHeightMm: 297,
  colorMode: 'black_and_white',
  sides: 'single_sided',
  copies: 1,
  sources: [
    {
      assetId: 'asset_a_1234567890',
      pageSelection: 'all',
      copies: 1,
      groupId: 'cmb_a',
    },
    {
      assetId: 'asset_b_1234567890',
      pageSelection: 'all',
      copies: 1,
      groupId: 'cmb_a',
    },
  ],
  groups: [
    {
      groupId: 'cmb_a',
      paperSize: 'A4',
      paperWidthMm: 210,
      paperHeightMm: 297,
      colorMode: 'black_and_white',
      sides: 'single_sided',
      sourceAssetIds: ['asset_a_1234567890', 'asset_b_1234567890'],
    },
  ],
  placements: [
    {
      assetId: 'asset_a_1234567890',
      pageNumber: 1,
      sourceCopyNumber: 1,
      sheetNumber: 1,
      side: 'front',
      xMm: 10,
      yMm: 10,
      widthMm: 90,
      heightMm: 60,
      rotationDegrees: 0,
      groupId: 'cmb_a',
    },
    {
      assetId: 'asset_b_1234567890',
      pageNumber: 1,
      sourceCopyNumber: 1,
      sheetNumber: 1,
      side: 'front',
      xMm: 110,
      yMm: 10,
      widthMm: 90,
      heightMm: 60,
      rotationDegrees: 0,
      groupId: 'cmb_a',
    },
  ],
};

describe('Smart Paper UAT placeholder dismissal & summary consistency', () => {
  it('uses the compact Add Photo action when the placeholder is hidden', () => {
    const docs = [
      {
        assetId: 'asset_a_1234567890',
        filename: 'a.jpg',
        pageCount: 1,
        previewUrl: '/a.jpg',
      },
      {
        assetId: 'asset_b_1234567890',
        filename: 'b.jpg',
        pageCount: 1,
        previewUrl: '/b.jpg',
      },
    ];
    const view = computeEditorFaceView(twoPhotoLayout, docs, undefined, 0);
    const baseProps = {
      view,
      selection: view.visible[0],
      layout: twoPhotoLayout,
      docs,
      faceIdx: 0,
      onSelectIdx: vi.fn(),
      onSelectFace: vi.fn(),
      updatePlacement: vi.fn(),
      onRemovePlacement: vi.fn(),
      onAddToActiveSheet: vi.fn(),
      onDismissInCanvasAdd: vi.fn(),
      onOpenAddPrompt: vi.fn(),
    };
    const withBox = render(
      React.createElement(SmartPaperInCanvasAddBox, {
        style: { left: '5%', top: '30%', width: '90%', height: '40%' },
        onAdd: vi.fn(),
        onDismiss: vi.fn(),
      })
    );
    expect(withBox).toContain('sf-canvas-add-wrap');
    expect(withBox).toContain('sf-canvas-add-dismiss');
    expect(withBox).toContain('aria-label="Add Photo"');
    expect(withBox).toContain('<svg');
    expect(withBox).not.toContain('>Add Photo<');

    const dismissed = render(
      React.createElement(SmartPaperPlacementEditor, {
        ...baseProps,
        inCanvasAddDismissed: true,
      })
    );
    expect(dismissed).not.toContain('sf-canvas-add-wrap');
    expect(dismissed).not.toContain('sf-canvas-add-dismiss');
    expect(dismissed.match(/aria-label="Add Photo"/g)).toHaveLength(1);
    expect(dismissed).toContain('sf-edit-add-btn');
    expect(dismissed).toContain('a.jpg');
    expect(dismissed).toContain('b.jpg');
    expect(render(React.createElement(SmartPaperAddButton, { onClick: vi.fn() }))).toContain(
      'Add Photo'
    );
  });

  it('keeps Crop, Cancel and Save & Continue in one action row', () => {
    const markup = render(
      React.createElement(SmartPaperEditorActions, {
        confirmExitOpen: false,
        isValid: true,
        onCrop: vi.fn(),
        onCancel: vi.fn(),
        onSave: vi.fn(),
        onContinueEditing: vi.fn(),
        onDiscardExit: vi.fn(),
      })
    );
    expect(markup).toMatch(/sf-edit-image-action-row.*>Crop<.*>Cancel<.*>Save &amp; Continue</);
  });

  it('displays 2 sources on 1 sheet accurately and preserves reopen seed', () => {
    const plan = planAddDocumentsToLayout({
      baseLayout: {
        ...twoPhotoLayout,
        sources: [twoPhotoLayout.sources[0]!],
        groups: [
          {
            ...twoPhotoLayout.groups![0]!,
            sourceAssetIds: ['asset_a_1234567890'],
          },
        ],
        placements: [twoPhotoLayout.placements[0]!],
      },
      configs: twoPhotoLayout.sources.map((s) => ({
        assetId: s.assetId,
        paperSize: 'A4',
        colorMode: 'black_and_white',
        sides: 'single_sided',
        orientation: 'portrait',
        scaling: 'fit_to_page',
        pageSelection: 'all',
        copies: 1,
      })),
      pageCounts: { asset_a_1234567890: 1, asset_b_1234567890: 1 },
      aspectRatios: new Map([
        ['asset_a_1234567890', 1.5],
        ['asset_b_1234567890', 1.5],
      ]),
      cardIds: new Set(),
      cropsByAsset: new Map(),
      newAssetIds: ['asset_b_1234567890'],
      mode: 'same_page',
      targetFace: { groupId: 'cmb_a', sheetNumber: 1, side: 'front' },
    });
    expect(plan.layout.placements).toHaveLength(2);
    expect(deriveInitialAdjustmentSeed([], plan.layout).combined.size).toBe(2);

    const breakdown = render(
      React.createElement(OrderItemsBreakdown, {
        items: [
          {
            itemId: 'sp_1',
            assetId: 'asset_composed_1',
            filename: 'Smart Paper Layout — Copy 1 — Group 1.pdf',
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
            smartPaperLayoutHash: 'a'.repeat(64),
          },
        ],
      })
    );
    expect(breakdown).toContain('Custom Page Layout');
    expect(breakdown).toContain('1 sheet × 1 copy');

    const opHtml = render(
      React.createElement(SmartPaperOrderSummary, {
        order: {
          smartPaperLayout: { layout: plan.layout, layoutHash: 'a'.repeat(64) },
          items: [{ paperSize: 'A4' }],
          totalSheets: 1,
        } as OrderRecord,
      })
    );
    expect(opHtml).toContain('2 sources');
    expect(opHtml).toContain('1 sheet/layout');
  });
});
