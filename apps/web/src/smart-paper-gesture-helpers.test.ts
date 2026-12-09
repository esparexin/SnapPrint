import { describe, expect, it } from 'vitest';
import { inferUploadMimeType } from '../app/s/[slug]/document-upload-helpers';
import {
  computeCardFramerKeyDelta,
  computeCornerResizePatch,
  computePlacementKeyPatch,
  getRotatedPlacementInnerStyle,
  resizeCropByCornerHandle,
} from '../app/s/[slug]/smart-paper-gesture-helpers';
import {
  buildSmartPaperLayout,
  deriveInitialAdjustmentSeed,
} from '../app/s/[slug]/smart-paper-layout-builder';
import { findFreeSlotOnPage, planAddDocumentsToLayout } from '@snapprint/domain';
import { RESIZE_HANDLE_MIN_SIZE_PX } from '../app/s/[slug]/smart-paper-placement-tile';
import {
  listLayoutSheetFaces,
  resolveTargetFaceIndex,
} from '../app/s/[slug]/smart-paper-sheet-labels';
import {
  computeAspectRatioSignature,
  computeFirstSelectedPdfPage,
  getPaperCanvasStyle,
} from '../app/s/[slug]/smart-paper-ui-helpers';

const baseCfg = (assetId: string) => ({
  assetId,
  paperSize: 'A4' as const,
  colorMode: 'color' as const,
  sides: 'single_sided' as const,
  orientation: 'portrait' as const,
  scaling: 'fit_to_page' as const,
  pageSelection: '1',
  copies: 1,
});

describe('Smart Paper Gesture Helpers, Visual Crop & Same/Different Page', () => {
  it('propagates optional non-card visual crop and aspect ratio', () => {
    const assetId = 'asset_pdf_crop_123456';
    const visualCrop = { xRatio: 0.1, yRatio: 0.2, widthRatio: 0.4, heightRatio: 0.5 };
    const layout = buildSmartPaperLayout([baseCfg(assetId)], { [assetId]: 1 }, [], {
      cropsByAsset: new Map([[assetId, visualCrop]]),
      aspectRatiosByAsset: new Map([[assetId, 1.0]]),
    });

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

    expect(computePlacementKeyPatch('ArrowRight', true, placement, 210, 297)?.xMm).toBe(21);
    expect(computePlacementKeyPatch('+', false, placement, 210, 297)?.widthMm).toBeGreaterThan(100);
    const resizedSmall = computeCornerResizePatch(placement, 210, 297, 420, 594, 20, 10);
    const resizedLarge = computeCornerResizePatch(placement, 210, 297, 420, 594, 40, 20);
    expect(resizedSmall.widthMm).toBeGreaterThan(100);
    expect(resizedLarge.widthMm!).toBeGreaterThan(resizedSmall.widthMm!);
    expect(resizedLarge.widthMm! / resizedLarge.heightMm!).toBeCloseTo(100 / 60, 2);
    expect(inferUploadMimeType({ name: 'photo.png', type: 'image/png' })).toBe('image/png');
    expect(inferUploadMimeType({ name: 'photo.PNG', type: 'image/x-png' })).toBe('image/png');
    expect(inferUploadMimeType({ name: 'scan.png', type: 'application/octet-stream' })).toBe(
      'image/png'
    );
    expect(inferUploadMimeType({ name: 'notes.txt', type: 'text/plain' })).toBeNull();
    expect(computeFirstSelectedPdfPage('2, 4-5', 6)).toBe(2);
    expect(computeCardFramerKeyDelta('+', 0, 0, 1.5)).toEqual({ panX: 0, panY: 0, zoom: 1.7 });

    const portraitStyle = getPaperCanvasStyle(210, 297);
    expect(portraitStyle.aspectRatio).toBe('210 / 297');
    expect(String(getPaperCanvasStyle(297, 210).maxWidth)).toContain('1.4143');
    expect(RESIZE_HANDLE_MIN_SIZE_PX).toBeGreaterThanOrEqual(44);
    expect(computeAspectRatioSignature(new Map([[placement.assetId, 0.7]]))).not.toBe(
      computeAspectRatioSignature(new Map([[placement.assetId, 1.5]]))
    );
  });

  it('adds photo to Same Page without altering existing items, detects full-sheet space limits, and adds Different Page preserving Page 1', () => {
    const a1 = 'asset_page_one_123456';
    const a2 = 'asset_page_two_123456';
    const a3 = 'asset_page_thr_123456';
    const seed = deriveInitialAdjustmentSeed([baseCfg(a1), baseCfg(a2)]);
    expect(seed.combined.size).toBe(0);

    // 1. Landscape photo leaves space below it on Page 1; incompatible settings on Same Page are rejected cleanly without override
    const initial = buildSmartPaperLayout([baseCfg(a1)], { [a1]: 1 }, [], {
      aspectRatiosByAsset: new Map([[a1, 1.5]]),
    });
    const originalA1 = { ...initial.placements[0]! };
    const incompatiblePlan = planAddDocumentsToLayout({
      baseLayout: initial,
      configs: [baseCfg(a1), { ...baseCfg(a2), colorMode: 'black_and_white' }],
      pageCounts: { [a1]: 1, [a2]: 1 },
      aspectRatios: new Map([
        [a1, 1.5],
        [a2, 1.5],
      ]),
      cardIds: new Set(),
      cropsByAsset: new Map(),
      newAssetIds: [a2],
      mode: 'same_page',
      targetFace: { groupId: initial.groups![0]!.groupId, sheetNumber: 1, side: 'front' },
    });
    expect(incompatiblePlan.incompatibleAssetIds).toEqual([a2]);
    expect(incompatiblePlan.layout.placements).toEqual(initial.placements);

    const samePagePlan = planAddDocumentsToLayout({
      baseLayout: initial,
      configs: [baseCfg(a1), baseCfg(a2)],
      pageCounts: { [a1]: 1, [a2]: 1 },
      aspectRatios: new Map([
        [a1, 1.5],
        [a2, 1.5],
      ]),
      cardIds: new Set(),
      cropsByAsset: new Map(),
      newAssetIds: [a2],
      mode: 'same_page',
      targetFace: { groupId: initial.groups![0]!.groupId, sheetNumber: 1, side: 'front' },
    });
    expect(samePagePlan.unplacedAssetIds).toEqual([]);
    expect(samePagePlan.incompatibleAssetIds).toEqual([]);
    expect(samePagePlan.layout.placements).toHaveLength(2);
    expect(samePagePlan.layout.placements[0]).toMatchObject(originalA1);
    expect(samePagePlan.layout.placements[1]!.sheetNumber).toBe(1);
    expect(samePagePlan.layout.placements[1]!.yMm).toBeGreaterThanOrEqual(originalA1.heightMm);

    // Different Page with distinct A3/B&W settings uses centralized domain dimensions without overriding settings
    const a3DiffPlan = planAddDocumentsToLayout({
      baseLayout: samePagePlan.layout,
      configs: [
        baseCfg(a1),
        baseCfg(a2),
        { ...baseCfg(a3), paperSize: 'A3', colorMode: 'black_and_white' },
      ],
      pageCounts: { [a1]: 1, [a2]: 1, [a3]: 1 },
      aspectRatios: new Map([
        [a1, 1.5],
        [a2, 1.5],
        [a3, 1.0],
      ]),
      cardIds: new Set(),
      cropsByAsset: new Map(),
      newAssetIds: [a3],
      mode: 'different_page',
      targetFace: { groupId: initial.groups![0]!.groupId, sheetNumber: 1, side: 'front' },
    });
    expect(a3DiffPlan.layout.groups?.[1]?.paperSize).toBe('A3');
    expect(a3DiffPlan.layout.groups?.[1]?.paperWidthMm).toBe(297);
    expect(a3DiffPlan.layout.groups?.[1]?.paperHeightMm).toBe(420);

    // 2. Different Page adds Sheet 2 while preserving Sheet 1 untouched and resolving navigation index
    const diffPlan = planAddDocumentsToLayout({
      baseLayout: samePagePlan.layout,
      configs: [baseCfg(a1), baseCfg(a2), baseCfg(a3)],
      pageCounts: { [a1]: 1, [a2]: 1, [a3]: 1 },
      aspectRatios: new Map([
        [a1, 1.5],
        [a2, 1.5],
        [a3, 1.2],
      ]),
      cardIds: new Set(),
      cropsByAsset: new Map(),
      newAssetIds: [a3],
      mode: 'different_page',
      targetFace: { groupId: initial.groups![0]!.groupId, sheetNumber: 1, side: 'front' },
    });
    expect(diffPlan.unplacedAssetIds).toEqual([]);
    expect(diffPlan.layout.placements).toHaveLength(3);
    expect(diffPlan.layout.placements.slice(0, 2)).toEqual(samePagePlan.layout.placements);
    expect(diffPlan.targetFace?.sheetNumber).toBe(2);
    expect(resolveTargetFaceIndex(diffPlan.layout, diffPlan.targetFace)).toBe(1);

    const faces = listLayoutSheetFaces(
      (diffPlan.layout.groups ?? []).map((g) => ({
        ...g,
        placements: diffPlan.layout.placements.filter((p) => p.groupId === g.groupId),
      }))
    );
    expect(faces.map((f) => f.displayPageNumber)).toEqual([1, 2]);

    // 3. Full-bleed Page 1 triggers insufficient-space warning without shrinking/moving existing placement
    const fullLayout = buildSmartPaperLayout([baseCfg(a1)], { [a1]: 1 }, []);
    const fullSlot = findFreeSlotOnPage(fullLayout.placements, 210, 297, 1.5, false);
    expect(fullSlot.fits).toBe(false);
    const blockedPlan = planAddDocumentsToLayout({
      baseLayout: fullLayout,
      configs: [baseCfg(a1), baseCfg(a2)],
      pageCounts: { [a1]: 1, [a2]: 1 },
      aspectRatios: new Map([[a2, 1.5]]),
      cardIds: new Set(),
      cropsByAsset: new Map(),
      newAssetIds: [a2],
      mode: 'same_page',
      targetFace: { groupId: fullLayout.groups![0]!.groupId, sheetNumber: 1, side: 'front' },
    });
    expect(blockedPlan.unplacedAssetIds).toEqual([a2]);
    expect(blockedPlan.insufficientSpaceMessage).toContain('Not enough free space on Page 1');
    expect(blockedPlan.layout.placements).toEqual(fullLayout.placements);
  });
});
