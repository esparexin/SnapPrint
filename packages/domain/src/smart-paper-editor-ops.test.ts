import { describe, expect, it } from 'vitest';
import { SmartPaperLayout } from '@snapprint/contracts';
import {
  applyCropToVisualPlacement,
  findLargestEmptyRegionOnFace,
  removePlacementFromLayout,
  resizeVisualPlacementFromCorner,
  rotatePlacementWithClamp,
  validateSmartPaperLayout,
} from './index.js';

const baseLayout: SmartPaperLayout = {
  version: 1,
  paperSize: 'A4',
  paperWidthMm: 210,
  paperHeightMm: 297,
  colorMode: 'color',
  sides: 'single_sided',
  copies: 1,
  sources: [
    { assetId: 'asset_1111111111111111', pageSelection: '1', copies: 1, groupId: 'g1' },
    { assetId: 'asset_2222222222222222', pageSelection: '1', copies: 1, groupId: 'g1' },
  ],
  groups: [
    {
      groupId: 'g1',
      paperSize: 'A4',
      paperWidthMm: 210,
      paperHeightMm: 297,
      colorMode: 'color',
      sides: 'single_sided',
      sourceAssetIds: ['asset_1111111111111111', 'asset_2222222222222222'],
    },
  ],
  placements: [
    {
      assetId: 'asset_1111111111111111',
      pageNumber: 1,
      sourceCopyNumber: 1,
      sheetNumber: 1,
      side: 'front',
      xMm: 10,
      yMm: 15,
      widthMm: 90,
      heightMm: 60,
      rotationDegrees: 90,
      crop: { xRatio: 0.1, yRatio: 0.1, widthRatio: 0.8, heightRatio: 0.8 },
      groupId: 'g1',
    },
    {
      assetId: 'asset_2222222222222222',
      pageNumber: 1,
      sourceCopyNumber: 1,
      sheetNumber: 2,
      side: 'front',
      xMm: 0,
      yMm: 0,
      widthMm: 100,
      heightMm: 120,
      rotationDegrees: 0,
      groupId: 'g1',
    },
  ],
};

describe('Smart Paper editor domain helpers', () => {
  it('detects usable empty region respecting margins and rotated placements', () => {
    const topHalfOnly = [
      {
        ...baseLayout.placements[0]!,
        xMm: 0,
        yMm: 0,
        widthMm: 210,
        heightMm: 140,
        rotationDegrees: 0 as const,
      },
    ];
    const bottom = findLargestEmptyRegionOnFace(topHalfOnly, 210, 297);
    expect(bottom).toEqual({ xMm: 0, yMm: 140, widthMm: 210, heightMm: 157 });

    const withMargin = findLargestEmptyRegionOnFace(topHalfOnly, 210, 297, {
      topMm: 10,
      rightMm: 10,
      bottomMm: 10,
      leftMm: 10,
    });
    expect(withMargin).toEqual({ xMm: 10, yMm: 140, widthMm: 190, heightMm: 147 });

    const full = findLargestEmptyRegionOnFace(
      [{ ...topHalfOnly[0]!, widthMm: 210, heightMm: 290 }],
      210,
      297
    );
    expect(full).toBeNull();
  });

  it('removes one placement while preserving remaining placements and compacting sheets', () => {
    const withoutFirst = removePlacementFromLayout(baseLayout, 0)!;
    expect(withoutFirst.placements).toHaveLength(1);
    expect(withoutFirst.placements[0]!.assetId).toBe('asset_2222222222222222');
    expect(withoutFirst.placements[0]!.sheetNumber).toBe(1);
    expect(withoutFirst.placements[0]!.widthMm).toBe(100);
    expect(withoutFirst.placements[0]!.heightMm).toBe(120);
    expect(withoutFirst.sources.map((s) => s.assetId)).toEqual(['asset_2222222222222222']);
    const check = validateSmartPaperLayout(withoutFirst, new Map([['asset_2222222222222222', 1]]));
    expect(check.valid).toBe(true);
    expect(removePlacementFromLayout(withoutFirst, 0)).toBeNull();
  });

  it('resizes proportionally from nw/sw/se corners and clamps 90-degree rotations inside sheet', () => {
    const p = {
      ...baseLayout.placements[0]!,
      xMm: 40,
      yMm: 50,
      widthMm: 100,
      heightMm: 60,
      rotationDegrees: 0 as const,
    };
    const nw = resizeVisualPlacementFromCorner(p, 210, 297, 'nw', -20, -12);
    expect(nw.widthMm).toBeGreaterThan(100);
    expect(nw.widthMm / nw.heightMm).toBeCloseTo(100 / 60, 2);
    expect(nw.xMm + nw.widthMm).toBeCloseTo(140, 1);
    expect(nw.yMm + nw.heightMm).toBeCloseTo(110, 1);

    const tall = { ...p, xMm: 0, yMm: 0, widthMm: 140, heightMm: 280 };
    const rotated = rotatePlacementWithClamp(tall, 210, 297, 90);
    expect(rotated.rotationDegrees).toBe(90);
    expect(rotated.heightMm).toBeLessThanOrEqual(210);
    expect(rotated.xMm).toBeGreaterThanOrEqual(0);
    expect(rotated.yMm).toBeGreaterThanOrEqual(0);
  });

  it('scales crop placements proportionally without zooming across repeated and rotated crops', () => {
    const start = {
      ...baseLayout.placements[0]!,
      xMm: 10,
      yMm: 15,
      widthMm: 100,
      heightMm: 200,
      rotationDegrees: 0 as const,
      crop: undefined,
    };
    const first = applyCropToVisualPlacement(
      start,
      210,
      297,
      { xRatio: 0.1, yRatio: 0.25, widthRatio: 0.5, heightRatio: 0.5 },
      0.5
    );
    expect(first.widthMm).toBe(50);
    expect(first.heightMm).toBe(100);
    expect(first.crop).toEqual({ xRatio: 0.1, yRatio: 0.25, widthRatio: 0.5, heightRatio: 0.5 });

    const second = applyCropToVisualPlacement(
      first,
      210,
      297,
      { xRatio: 0.1, yRatio: 0.25, widthRatio: 0.8, heightRatio: 0.2 },
      0.5
    );
    expect(second.widthMm).toBe(80);
    expect(second.heightMm).toBe(40);
    expect(second.widthMm / second.heightMm).toBeCloseTo(2, 2);

    const reset = applyCropToVisualPlacement(second, 210, 297, undefined, 0.5);
    expect(reset.widthMm).toBe(100);
    expect(reset.heightMm).toBe(200);

    const tiny = applyCropToVisualPlacement(
      { ...start, rotationDegrees: 90 as const, xMm: 0, yMm: 0 },
      210,
      297,
      { xRatio: 0.2, yRatio: 0.2, widthRatio: 0.1, heightRatio: 0.05 },
      0.5
    );
    expect(tiny.widthMm).toBeGreaterThanOrEqual(15);
    expect(tiny.heightMm).toBeGreaterThanOrEqual(15);
    expect(tiny.widthMm / tiny.heightMm).toBeCloseTo((0.5 * 0.1) / 0.05, 2);
  });
});
