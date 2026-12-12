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
import { DocumentConfigForm } from '../app/s/[slug]/document-config-form';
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
  it('offers Portrait and Landscape in Edit Image and hides orientation in photo settings and preview', () => {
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
    expect(editor).toContain('>Portrait</option>');
    expect(editor).toContain('>Landscape</option>');
    expect(editor).not.toContain('>Auto</option>');

    const savedConfig = { ...config, orientation: 'landscape' as const };
    const settings = render(
      React.createElement(DocumentConfigForm, {
        ...doc,
        config: savedConfig,
        capabilities: {
          supportedPaperSizes: ['A4'],
          supportsDuplex: false,
          supportsColor: false,
          supportedDuplexSizes: [],
        },
        smartPaperActive: true,
        onUpdate: vi.fn(),
        onPreview: vi.fn(),
        onRemove: vi.fn(),
      })
    );
    expect(settings).toContain('Paper Size');
    expect(settings).not.toContain('Orientation');
    const preview = render(
      React.createElement(DocumentPreviewModal, {
        ...doc,
        slug: 'demo',
        sessionId: 'session',
        token: 'token',
        config: savedConfig,
        onAdjust: vi.fn(),
        onClose: vi.fn(),
      })
    );
    expect(preview).toContain('Edit Image');
    expect(preview).not.toContain('Landscape');
  });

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
    expect(saved.nextConfigs[0]?.orientation).toBe('landscape');
  });
});
