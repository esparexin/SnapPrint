import { describe, expect, it } from 'vitest';
import { SmartPaperLayout } from '@snapprint/contracts';
import {
  computeCommittedRotationPatch,
  computeCornerResizePatch,
  snapQuarterTurnDegrees,
} from '../app/s/[slug]/smart-paper-gesture-helpers';
import {
  deriveEffectiveConfigsFromLayout,
  patchAssetCropInLayout,
} from '../app/s/[slug]/smart-paper-layout-mutations';
import {
  applyTargetSpecToConfigs,
  buildSyncedLayoutConfigs,
} from '../app/s/[slug]/storefront-document-actions';

describe('Smart Paper editor regressions', () => {
  it('snaps rotation handle drag to nearest 90-degree step and advances 90 on tap', () => {
    expect(snapQuarterTurnDegrees(0, 40)).toBe(0);
    expect(snapQuarterTurnDegrees(0, 50)).toBe(90);
    expect(snapQuarterTurnDegrees(90, 175)).toBe(270);

    const base = {
      assetId: 'asset_rot_12345678',
      pageNumber: 1,
      sourceCopyNumber: 1,
      sheetNumber: 1,
      side: 'front' as const,
      xMm: 20,
      yMm: 20,
      widthMm: 100,
      heightMm: 60,
      rotationDegrees: 0 as const,
    };
    const tap = computeCommittedRotationPatch(
      {
        kind: 'rotate',
        index: 0,
        centerX: 100,
        centerY: 100,
        startAngleDeg: -90,
        startX: 100,
        startY: 50,
        base,
      },
      { x: 101, y: 51 },
      210,
      297
    );
    expect(tap?.rotationDegrees).toBe(90);

    const resizedNw = computeCornerResizePatch(base, 210, 297, 420, 594, -20, -10, 'nw');
    expect(resizedNw.widthMm).toBeGreaterThan(100);
    expect(resizedNw.widthMm! / resizedNw.heightMm!).toBeCloseTo(100 / 60, 2);
  });

  it('clamps rotated 90-degree crops within sheet dimensions without distortion', () => {
    const layout: SmartPaperLayout = {
      version: 1,
      paperSize: 'A4',
      paperWidthMm: 210,
      paperHeightMm: 297,
      colorMode: 'color',
      sides: 'single_sided',
      copies: 1,
      sources: [{ assetId: 'asset_crop_1234567', pageSelection: '1', copies: 1 }],
      placements: [
        {
          assetId: 'asset_crop_1234567',
          pageNumber: 1,
          sourceCopyNumber: 1,
          sheetNumber: 1,
          side: 'front',
          xMm: 10,
          yMm: 10,
          widthMm: 150,
          heightMm: 100,
          rotationDegrees: 90,
        },
      ],
    };
    const patched = patchAssetCropInLayout(
      layout,
      'asset_crop_1234567',
      { xRatio: 0, yRatio: 0, widthRatio: 0.4, heightRatio: 0.8 },
      1.5
    );
    const p = patched.placements[0]!;
    // Effective rotated dimensions must stay within A4 (width = p.heightMm <= 210, height = p.widthMm <= 297)
    expect(p.heightMm).toBeLessThanOrEqual(210);
    expect(p.widthMm).toBeLessThanOrEqual(297);
    expect(p.xMm + p.heightMm).toBeLessThanOrEqual(210 + 0.01);
    expect(p.yMm + p.widthMm).toBeLessThanOrEqual(297 + 0.01);
  });

  it('syncs removed placements and active sheet specs without deleting server files', () => {
    const configs = [
      {
        assetId: 'asset_a_1234567890',
        paperSize: 'A4' as const,
        colorMode: 'color' as const,
        sides: 'single_sided' as const,
        orientation: 'portrait' as const,
        scaling: 'fit_to_page' as const,
        pageSelection: '1-2',
        copies: 2,
      },
      {
        assetId: 'asset_b_1234567890',
        paperSize: 'A4' as const,
        colorMode: 'color' as const,
        sides: 'single_sided' as const,
        orientation: 'portrait' as const,
        scaling: 'fit_to_page' as const,
        pageSelection: '1',
        copies: 1,
      },
    ];
    const layout: SmartPaperLayout = {
      version: 1,
      paperSize: 'A4',
      paperWidthMm: 210,
      paperHeightMm: 297,
      colorMode: 'color',
      sides: 'single_sided',
      copies: 1,
      sources: [{ assetId: 'asset_a_1234567890', pageSelection: '1', copies: 1 }],
      placements: [
        {
          assetId: 'asset_a_1234567890',
          pageNumber: 1,
          sourceCopyNumber: 1,
          sheetNumber: 1,
          side: 'front',
          xMm: 0,
          yMm: 0,
          widthMm: 100,
          heightMm: 100,
          rotationDegrees: 0,
        },
      ],
    };
    const synced = buildSyncedLayoutConfigs('demo', 'sess_1', configs, layout);
    expect(synced.detachedIds).toEqual(['asset_b_1234567890']);
    expect(synced.nextConfigs).toHaveLength(1);
    expect(synced.nextConfigs[0]).toMatchObject({ copies: 1, pageSelection: '1' });

    const inherited = applyTargetSpecToConfigs(
      'demo',
      'sess_1',
      synced.nextConfigs,
      'asset_c_1234567890',
      {
        paperSize: 'A4',
        colorMode: 'color',
        sides: 'double_sided',
      }
    );
    expect(inherited.find((c) => c.assetId === 'asset_c_1234567890')).toMatchObject({
      colorMode: 'color',
      sides: 'double_sided',
    });

    const effective = deriveEffectiveConfigsFromLayout(
      [...configs, inherited.find((c) => c.assetId === 'asset_c_1234567890')!],
      layout,
      new Set(['asset_b_1234567890'])
    );
    expect(effective.map((c) => c.assetId)).toEqual(['asset_a_1234567890', 'asset_c_1234567890']);
  });

  it('preserves portrait crop aspect ratio proportionally without stretching thin crops', () => {
    const layout: SmartPaperLayout = {
      version: 1,
      paperSize: 'A4',
      paperWidthMm: 210,
      paperHeightMm: 297,
      colorMode: 'black_and_white',
      sides: 'single_sided',
      copies: 1,
      sources: [{ assetId: 'asset_port_1234567', pageSelection: '1', copies: 1 }],
      placements: [
        {
          assetId: 'asset_port_1234567',
          pageNumber: 1,
          sourceCopyNumber: 1,
          sheetNumber: 1,
          side: 'front',
          xMm: 0,
          yMm: 0,
          widthMm: 40,
          heightMm: 80,
          rotationDegrees: 0,
        },
      ],
    };
    // Portrait source (0.5) cropped to thin vertical strip (0.2 x 0.9) => aspect = 0.5 * 0.2 / 0.9 = 0.1111
    const patched = patchAssetCropInLayout(
      layout,
      'asset_port_1234567',
      { xRatio: 0.2, yRatio: 0.05, widthRatio: 0.2, heightRatio: 0.9 },
      0.5
    );
    const p = patched.placements[0]!;
    expect(p.widthMm / p.heightMm).toBeCloseTo(0.5 * (0.2 / 0.9), 2);
  });
});
