import { describe, expect, it } from 'vitest';
import {
  computeCardFramerKeyDelta,
  computeCornerResizePatch,
  computePlacementKeyPatch,
  getRotatedPlacementInnerStyle,
  resizeCropByCornerHandle,
} from '../app/s/[slug]/smart-paper-gesture-helpers';
import { buildSmartPaperLayout } from '../app/s/[slug]/smart-paper-layout-builder';
import {
  computeFirstSelectedPdfPage,
  getPaperCanvasStyle,
} from '../app/s/[slug]/smart-paper-ui-helpers';

describe('Smart Paper Gesture Helpers & Visual Crop Layout', () => {
  it('propagates optional non-card visual crop and cropped aspect ratio for images and adjusted PDF pages', () => {
    const assetId = 'asset_pdf_crop_123456';
    const visualCrop = { xRatio: 0.1, yRatio: 0.2, widthRatio: 0.4, heightRatio: 0.5 };
    const layout = buildSmartPaperLayout(
      [
        {
          assetId,
          paperSize: 'A4',
          colorMode: 'color',
          sides: 'single_sided',
          orientation: 'portrait',
          scaling: 'fit_to_page',
          pageSelection: '1',
          copies: 1,
        },
      ],
      { [assetId]: 1 },
      [],
      {
        combinedAssetIds: new Set([assetId]),
        cropsByAsset: new Map([[assetId, visualCrop]]),
        aspectRatiosByAsset: new Map([[assetId, 1.0]]),
      }
    );

    expect(layout.placements).toHaveLength(1);
    const placement = layout.placements[0];
    expect(placement.frameMode).toBe('visual');
    expect(placement.crop).toEqual(visualCrop);
    expect(placement.widthMm / placement.heightMm).toBeCloseTo(0.8, 2);
  });

  it('handles crop corner handles, rotated crop transform parity, keyboard nudges, and proportional resize', () => {
    const cropped = resizeCropByCornerHandle(
      { xRatio: 0.1, yRatio: 0.1, widthRatio: 0.8, heightRatio: 0.8 },
      'nw',
      0.15,
      0.1
    );
    expect(cropped.xRatio).toBeCloseTo(0.25, 4);
    expect(cropped.yRatio).toBeCloseTo(0.2, 4);
    expect(cropped.widthRatio).toBeCloseTo(0.65, 4);
    expect(cropped.heightRatio).toBeCloseTo(0.7, 4);

    const placement = {
      assetId: 'asset_gesture_123456',
      pageNumber: 1,
      sourceCopyNumber: 1,
      sheetNumber: 1,
      side: 'front' as const,
      xMm: 20,
      yMm: 30,
      widthMm: 100,
      heightMm: 60,
      rotationDegrees: 90 as const,
      frameMode: 'visual' as const,
    };

    const rotatedStyle = getRotatedPlacementInnerStyle(placement);
    expect(rotatedStyle.transform).toContain('rotate(90deg)');
    expect(Number.parseFloat(String(rotatedStyle.width))).toBeCloseTo((100 / 60) * 100, 1);

    const moved = computePlacementKeyPatch('ArrowRight', true, placement, 210, 297);
    expect(moved?.xMm).toBe(21);
    const scaled = computePlacementKeyPatch('+', false, placement, 210, 297);
    expect(scaled?.widthMm).toBeGreaterThan(placement.widthMm);
    const cornerResized = computeCornerResizePatch(placement, 210, 297, 100, 200, 20, 0);
    expect(cornerResized.widthMm).toBeGreaterThan(100);
    expect(computeFirstSelectedPdfPage('2, 4-5', 6)).toBe(2);
    expect(computeCardFramerKeyDelta('+', 0, 0, 1.5)).toEqual({ panX: 0, panY: 0, zoom: 1.7 });

    const portraitStyle = getPaperCanvasStyle(210, 297);
    expect(portraitStyle.aspectRatio).toBe('210 / 297');
    expect(portraitStyle.maxHeight).toBeUndefined();
    const landscapeStyle = getPaperCanvasStyle(297, 210);
    expect(landscapeStyle.aspectRatio).toBe('297 / 210');
    expect(String(landscapeStyle.maxWidth)).toContain('1.4143');
  });
});
