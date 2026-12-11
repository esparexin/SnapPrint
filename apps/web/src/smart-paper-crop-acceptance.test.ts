import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRender } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { DocumentPrintConfig, SmartPaperLayout } from '@snapprint/contracts';
import { updateSmartPaperSettings } from '@snapprint/domain';
import { findDocumentCrop } from '../app/s/[slug]/smart-crop-detection';
import { createDocumentRaster } from './smart-crop-fixture';
import { SmartPaperPreviewSurface } from '../app/components/smart-paper-preview-surface';
import { patchAssetCropInLayout } from '../app/s/[slug]/smart-paper-layout-mutations';
import { SmartPaperCropOverlay } from '../app/s/[slug]/smart-paper-crop-overlay';
import { resolveSmartPaperPreviewGroup } from '../app/s/[slug]/smart-paper-sheet-labels';
import {
  clearStoredDraftState,
  loadDraftSmartPaperLayout,
  reconcileWorkflowDraft,
  storeDraftState,
} from './storefront-draft-storage';

const render = untypedRender as (el: React.ReactElement) => string;

function installMemorySessionStorage() {
  const store = new Map<string, string>();
  const mockStorage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (k: string) => store.get(k) ?? null,
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    removeItem: (k: string) => void store.delete(k),
    setItem: (k: string, v: string) => void store.set(k, v),
  };
  Object.defineProperty(globalThis, 'window', {
    value: { sessionStorage: mockStorage },
    configurable: true,
    writable: true,
  });
  return store;
}

const twoAssetCombinedLayout: SmartPaperLayout = {
  version: 1,
  paperSize: 'A4',
  paperWidthMm: 210,
  paperHeightMm: 297,
  colorMode: 'black_and_white',
  sides: 'single_sided',
  copies: 1,
  sources: [
    { assetId: 'asset_port_11111111', pageSelection: '1', copies: 1, groupId: 'cmb_1' },
    { assetId: 'asset_land_22222222', pageSelection: '1', copies: 1, groupId: 'cmb_1' },
  ],
  groups: [
    {
      groupId: 'cmb_1',
      paperSize: 'A4',
      paperWidthMm: 210,
      paperHeightMm: 297,
      colorMode: 'black_and_white',
      sides: 'single_sided',
      sourceAssetIds: ['asset_port_11111111', 'asset_land_22222222'],
    },
  ],
  placements: [
    {
      assetId: 'asset_port_11111111',
      pageNumber: 1,
      sourceCopyNumber: 1,
      sheetNumber: 1,
      side: 'front',
      xMm: 10,
      yMm: 10,
      widthMm: 50,
      heightMm: 100,
      rotationDegrees: 0,
      crop: { xRatio: 0.1, yRatio: 0.1, widthRatio: 0.5, heightRatio: 0.5 },
      groupId: 'cmb_1',
    },
    {
      assetId: 'asset_land_22222222',
      pageNumber: 1,
      sourceCopyNumber: 1,
      sheetNumber: 1,
      side: 'front',
      xMm: 10,
      yMm: 130,
      widthMm: 120,
      heightMm: 80,
      rotationDegrees: 90,
      groupId: 'cmb_1',
    },
  ],
};

describe('Smart Paper crop, preview & session persistence acceptance', () => {
  it('shrinks placement proportionally on trim crop without zooming or colliding into neighbors', () => {
    const cropped = patchAssetCropInLayout(
      twoAssetCombinedLayout,
      'asset_port_11111111',
      { xRatio: 0.2, yRatio: 0.2, widthRatio: 0.25, heightRatio: 0.5 },
      0.5
    );
    const first = cropped.placements[0]!;
    expect(first.widthMm).toBe(25);
    expect(first.heightMm).toBe(100);
    expect(cropped.placements[1]).toEqual(twoAssetCombinedLayout.placements[1]);
  });

  it('persists confirmed layout in sessionStorage across reload while /photos hydrates', () => {
    installMemorySessionStorage();
    const configs = [
      { assetId: 'asset_port_11111111', copies: 1 },
      { assetId: 'asset_land_22222222', copies: 1 },
    ];
    const pageCounts = { asset_port_11111111: 1, asset_land_22222222: 1 };
    storeDraftState('naimisha', 'sess_1', {
      smartPaperLayoutDraft: { layout: twoAssetCombinedLayout, ...{ key: 'legacy-key' } },
    });

    const loaded = loadDraftSmartPaperLayout('naimisha', 'sess_1');
    expect(loaded?.layout.placements[0]?.crop).toEqual(twoAssetCombinedLayout.placements[0]?.crop);

    const setLayoutSel = vi.fn();
    const onCleared = vi.fn();
    const refs = {
      current: {
        scope: { slug: 'naimisha', sessionId: 'sess_1', hasDocs: false },
        prevScope: 'naimisha:sess_1',
        hadDocs: false,
      },
    };
    reconcileWorkflowDraft({
      refs,
      layoutSel: loaded,
      activeConfigs: [],
      pageCounts: {},
      paused: false,
      setLayoutSel,
      onCleared,
    });
    expect(setLayoutSel).not.toHaveBeenCalled();

    refs.current.scope = { slug: 'naimisha', sessionId: 'sess_1', hasDocs: true };
    reconcileWorkflowDraft({
      refs,
      layoutSel: loaded,
      activeConfigs: configs,
      pageCounts,
      paused: false,
      setLayoutSel,
      onCleared,
    });
    expect(onCleared).not.toHaveBeenCalled();

    clearStoredDraftState('naimisha', 'sess_1');
    expect(loadDraftSmartPaperLayout('naimisha', 'sess_1')).toBeNull();
  });

  it('restores an applied suggestion and keeps its preview crop after a colour change', () => {
    installMemorySessionStorage();
    const crop = findDocumentCrop(
      createDocumentRaster(128, 192, [{ x: 25, y: 40, width: 65, height: 100 }])
    );
    expect(crop).not.toBeNull();
    const { assetId } = twoAssetCombinedLayout.sources[0]!;
    const layout = patchAssetCropInLayout(twoAssetCombinedLayout, assetId, crop!, 128 / 192);
    storeDraftState('naimisha', 'sess_1', { smartPaperLayoutDraft: { layout } });
    const restored = loadDraftSmartPaperLayout('naimisha', 'sess_1')!.layout;
    const config: DocumentPrintConfig = {
      assetId,
      paperSize: 'A4',
      colorMode: 'black_and_white',
      sides: 'single_sided',
      orientation: 'portrait',
      scaling: 'fit_to_page',
      pageSelection: '1',
      copies: 1,
    };
    const counts = Object.fromEntries(layout.sources.map((s) => [s.assetId, 1]));
    const updated = updateSmartPaperSettings(
      restored,
      config,
      { ...config, colorMode: 'color' },
      counts
    );
    if ('reason' in updated) throw new Error(updated.reason);
    expect(updated.layout.placements[0]?.crop).toEqual(crop);
    const html = render(
      React.createElement(SmartPaperPreviewSurface, {
        layout: updated.layout,
        assetId,
        docs: [{ assetId, pageCount: 1, filename: 'photo.jpg', previewUrl: '/photo.jpg' }],
      })
    );
    expect(html).toContain(`width:${100 / crop!.widthRatio}%`);
    expect(html).toContain(`left:${-(crop!.xRatio / crop!.widthRatio) * 100}%`);
  });
  it('renders combined Print Preview sheet with crop, rotation, and grayscale', () => {
    const docs = [
      {
        assetId: 'asset_port_11111111',
        filename: 'portrait.jpg',
        pageCount: 1,
        previewUrl: '/img/p.jpg',
      },
      {
        assetId: 'asset_land_22222222',
        filename: 'landscape.jpg',
        pageCount: 1,
        previewUrl: '/img/l.jpg',
      },
    ];
    const resolved = resolveSmartPaperPreviewGroup(
      twoAssetCombinedLayout,
      'asset_port_11111111',
      docs
    );
    expect(resolved?.faces).toHaveLength(1);
    expect(resolved?.facePlacements[0]).toHaveLength(2);

    const html = render(
      React.createElement(SmartPaperPreviewSurface, {
        layout: twoAssetCombinedLayout,
        assetId: 'asset_port_11111111',
        docs,
      })
    );
    expect(html).toContain('sf-preview-sheet');
    expect(html).toContain('/img/p.jpg');
    expect(html).toContain('/img/l.jpg');
    expect(html).toContain('grayscale(100%)');
    expect(html).toContain('width:200%');

    const cropHtml = render(
      React.createElement(SmartPaperCropOverlay, {
        filename: 'portrait.jpg',
        previewUrl: '/img/p.jpg',
        fallbackAspectRatio: 0.5,
        initialCrop: { xRatio: 0.1, yRatio: 0.1, widthRatio: 0.5, heightRatio: 0.5 },
        onApply: () => {},
        onCancel: () => {},
      })
    );
    expect(cropHtml).toContain('sf-crop-stage');
    expect(cropHtml).toContain('>Smart Crop<');
    expect(cropHtml).toContain('touch-action:none');
  });
});
