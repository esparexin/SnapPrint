import { describe, expect, it } from 'vitest';
import type { DocumentPrintConfig, SmartPaperLayout } from '@snapprint/contracts';
import { calculateSmartPaperLayoutPricing } from './smart-paper-pricing.js';
import { updateSmartPaperSettings } from './smart-paper-settings.js';

const current: DocumentPrintConfig = {
  assetId: 'asset_123456789012',
  paperSize: 'A4',
  colorMode: 'black_and_white',
  sides: 'single_sided',
  orientation: 'portrait',
  scaling: 'fit_to_page',
  copies: 1,
  pageSelection: 'all',
};
const edited: SmartPaperLayout['placements'][number] = {
  assetId: current.assetId,
  pageNumber: 1,
  sourceCopyNumber: 1,
  sheetNumber: 1,
  side: 'front',
  xMm: 25,
  yMm: 40,
  widthMm: 100,
  heightMm: 55,
  rotationDegrees: 90,
  crop: { xRatio: 0.1, yRatio: 0.2, widthRatio: 0.7, heightRatio: 0.5 },
  dimensionsConfirmed: true,
};
const original: SmartPaperLayout = {
  version: 1,
  paperSize: current.paperSize,
  paperWidthMm: 210,
  paperHeightMm: 297,
  colorMode: current.colorMode,
  sides: current.sides,
  copies: 1,
  sources: [{ assetId: current.assetId, copies: 1, pageSelection: 'all' }],
  placements: [edited],
};
const counts = { [current.assetId]: 1 };

function requireLayout(result: ReturnType<typeof updateSmartPaperSettings>) {
  if ('reason' in result) throw new Error(result.reason);
  return result.layout;
}

describe('updates to a confirmed Smart Paper layout', () => {
  it('applies paper, orientation and colour while preserving millimetre placements', () => {
    const updated = {
      ...current,
      paperSize: 'A3',
      orientation: 'landscape',
      colorMode: 'color',
    } as const;
    const next = requireLayout(updateSmartPaperSettings(original, current, updated, counts));
    expect(next).toMatchObject({
      paperSize: 'A3',
      paperWidthMm: 420,
      paperHeightMm: 297,
      colorMode: 'color',
      placements: [edited],
    });
    expect(calculateSmartPaperLayoutPricing(next).subtotalMinor).toBeGreaterThan(
      calculateSmartPaperLayoutPricing(original).subtotalMinor
    );
  });

  it('copies the edited placement and reuses its physical position when pairing duplex faces', () => {
    const simplexConfig = { ...current, copies: 2 };
    const simplex = requireLayout(
      updateSmartPaperSettings(original, current, simplexConfig, counts)
    );
    expect(simplex.placements).toEqual([
      edited,
      { ...edited, sourceCopyNumber: 2, sheetNumber: 2 },
    ]);
    expect(calculateSmartPaperLayoutPricing(simplex).totalSheets).toBe(2);

    const duplexConfig = { ...simplexConfig, sides: 'double_sided' } as const;
    const duplex = requireLayout(
      updateSmartPaperSettings(simplex, simplexConfig, duplexConfig, counts)
    );
    expect(duplex.placements).toEqual([edited, { ...edited, sourceCopyNumber: 2, side: 'back' }]);
    expect(calculateSmartPaperLayoutPricing(duplex).totalSheets).toBe(1);
    expect(requireLayout(updateSmartPaperSettings(duplex, duplexConfig, current, counts))).toEqual(
      original
    );
  });

  it('reports when rotated content would extend beyond the new paper size', () => {
    const layout = { ...original, placements: [{ ...edited, yMm: 150 }] };
    expect(
      updateSmartPaperSettings(layout, current, { ...current, paperSize: 'A5' }, counts)
    ).toEqual({ reason: 'A placement extends beyond the selected paper size.' });
    expect(layout.placements[0]?.yMm).toBe(150);
  });
});
