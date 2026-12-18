import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRender } from 'react-dom/server';
import type { SmartPaperLayout } from '@snapprint/contracts';
import {
  refitSmartPaperGroup,
  updateSmartPaperSettings,
  validateSmartPaperLayout,
} from '@snapprint/domain';
import { describe, expect, it, vi } from 'vitest';
import { StorefrontConfigureCard } from '../app/s/[slug]/storefront-configure-card';
import { deriveItemState } from '../app/s/[slug]/storefront-item-state';
import { DocumentPreviewModal } from '../app/s/[slug]/document-preview-modal';
import { createDefaultConfig } from '../app/s/[slug]/document-print-workflow-helpers';
import { SmartPaperAdjustmentEditor } from '../app/s/[slug]/smart-paper-adjustment-editor';
import { buildSyncedLayoutConfigs } from '../app/s/[slug]/storefront-document-actions';

const render = untypedRender as (element: React.ReactElement) => string;
const assetId = 'asset_image_12345678';
const doc = { assetId, filename: 'photo.jpg', mimeType: 'image/jpeg', pageCount: 1 };
const config = createDefaultConfig(assetId);
const crop = { xRatio: 0.1, yRatio: 0.1, widthRatio: 0.8, heightRatio: 0.8 };
const layout: SmartPaperLayout = {
  version: 1,
  paperSize: 'A4',
  paperWidthMm: 210,
  paperHeightMm: 297,
  colorMode: 'black_and_white',
  sides: 'single_sided',
  copies: 1,
  sources: [{ assetId, pageSelection: 'all', copies: 1 }],
  placements: [
    {
      assetId,
      pageNumber: 1,
      sourceCopyNumber: 1,
      sheetNumber: 1,
      side: 'front',
      xMm: 2,
      yMm: 15,
      widthMm: 270,
      heightMm: 200,
      rotationDegrees: 90,
      crop,
    },
  ],
};

describe('Photo print orientation', () => {
  it('offers Portrait and Landscape in Edit Image', () => {
    const editor = render(
      React.createElement(SmartPaperAdjustmentEditor, {
        docs: [doc],
        configs: [config],
        pageCounts: { [assetId]: 1 },
        initialLayout: layout,
        onApply: vi.fn(),
        onClose: vi.fn(),
      })
    );
    expect(editor).toContain('aria-label="Print orientation"');
    expect(editor).toContain('data-orientation-symbol="portrait"');
    expect(editor).toContain('data-orientation-symbol="landscape"');
    expect(editor).toContain('Portrait');
    expect(editor).toContain('Landscape');
    expect(editor).not.toContain('Auto');
    expect(editor).not.toContain('<select');
  });

  it.each([
    { name: 'a normal image', asset: doc, confirmed: false, savedLayout: undefined },
    { name: 'a confirmed image', asset: doc, confirmed: true, savedLayout: layout },
    {
      name: 'an unedited image next to a confirmed layout',
      asset: { ...doc, assetId: 'asset_image_23456789' },
      confirmed: false,
      savedLayout: layout,
    },
    {
      name: 'a PDF next to a confirmed layout',
      asset: {
        ...doc,
        assetId: 'asset_pdf_123456789',
        filename: 'document.pdf',
        mimeType: 'application/pdf',
      },
      confirmed: false,
      savedLayout: layout,
    },
  ])(
    'uses confirmed layout membership for orientation settings and preview of $name',
    ({ asset, confirmed, savedLayout }) => {
      const savedConfig = { ...config, assetId: asset.assetId, orientation: 'landscape' as const };
      const capabilities = {
        supportedPaperSizes: ['A4' as const, 'A3' as const],
        supportsDuplex: false,
        supportsColor: false,
        supportedDuplexSizes: [],
      };
      const itemState = deriveItemState({
        doc: asset,
        config: savedConfig,
        pageCount: asset.pageCount,
        capabilities,
        smartPaperLayout: savedLayout,
      });
      const settings = render(
        React.createElement(StorefrontConfigureCard, {
          doc: asset,
          config: savedConfig,
          itemState,
          capabilities,
          onUpdate: vi.fn(),
          onRemove: vi.fn(),
        })
      );
      expect(settings).toContain('Paper Size');
      expect(settings).not.toContain('<select');
      expect(settings.includes('aria-label="Orientation"')).toBe(!confirmed);
      const orientationSection =
        settings.match(/aria-label="Orientation"[\s\S]*?<\/div><\/div>/)?.[0] ?? '';
      expect(/role="radio" aria-checked="true"[^>]*>.*?Landscape/.test(orientationSection)).toBe(
        !confirmed
      );

      const preview = render(
        React.createElement(DocumentPreviewModal, {
          ...asset,
          slug: 'demo',
          sessionId: 'session',
          token: 'token',
          config: savedConfig,
          smartPaperLayout: savedLayout,
          docs: [doc, asset],
          onAdjust: vi.fn(),
          onClose: vi.fn(),
        })
      );
      expect(preview.includes('Edit Image')).toBe(asset.mimeType !== 'application/pdf');
      expect(preview.includes(' · Landscape')).toBe(!confirmed);
    }
  );

  it('requires a refit for an incompatible rotated placement and preserves its crop', () => {
    const counts = { [assetId]: 1 };
    const result = updateSmartPaperSettings(
      layout,
      config,
      { ...config, orientation: 'landscape' },
      counts
    );
    expect(result).toHaveProperty('reason');
    if (!('reason' in result) || !result.outOfBoundsLayout)
      throw new Error('Expected a refit candidate');
    expect(result.outOfBoundsLayout.placements).toEqual(layout.placements);
    const changed = refitSmartPaperGroup(result.outOfBoundsLayout, 'default', counts)!;
    expect(changed).toMatchObject({ paperWidthMm: 297, paperHeightMm: 210 });
    expect(changed.placements[0]).toMatchObject({ crop, rotationDegrees: 90 });
    expect(changed.placements[0]!.widthMm).toBeCloseTo(210);
    expect(validateSmartPaperLayout(changed, new Map([[assetId, 1]])).valid).toBe(true);
    expect(layout.paperWidthMm).toBe(210);
    const saved = buildSyncedLayoutConfigs('demo', 'session', [config], changed);
    expect(saved[0]?.orientation).toBe('landscape');
  });
});
