import { describe, expect, it } from 'vitest';
import { MIN_PRINT_SCALING_AGENT_VERSION } from '@snapprint/contracts';
import {
  arrangeSmartPaperDocuments,
  computeImagePhysicalMm,
  computeScaledDrawBoxMm,
  extractImagePhysicalDpi,
  isAgentVersionAtLeast,
  jobRequiresAdvancedScalingAgent,
  rotateMarginsClockwiseForLandscape,
  validateSmartPaperLayout,
} from './index.js';

function makePngWithPhys(unit: number, ppuX: number, ppuY: number): Uint8Array {
  const buf = new Uint8Array(8 + 25 + 21);
  buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  const dv = new DataView(buf.buffer);
  dv.setUint32(8, 13);
  buf.set([73, 72, 68, 82], 12); // IHDR
  dv.setUint32(16, 600);
  dv.setUint32(20, 400);
  dv.setUint32(33, 9);
  buf.set([112, 72, 89, 115], 37); // pHYs
  dv.setUint32(41, ppuX);
  dv.setUint32(45, ppuY);
  buf[49] = unit;
  return buf;
}

function makeJfifJpeg(units: number, xDensity: number, yDensity: number): Uint8Array {
  const buf = new Uint8Array(20);
  buf.set([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01], 0);
  buf[13] = units;
  new DataView(buf.buffer).setUint16(14, xDensity);
  new DataView(buf.buffer).setUint16(16, yDensity);
  buf.set([0xff, 0xd9], 18);
  return buf;
}

describe('Print scaling policy, DPI parsing, asymmetric margins & geometry', () => {
  it('extracts PNG pHYs meter density and ignores unitless PNG/JPEG ratios', () => {
    const png300 = makePngWithPhys(1, 11811, 11811);
    const dpi = extractImagePhysicalDpi(png300);
    expect(dpi.dpiX).toBeCloseTo(300, 0);
    expect(computeImagePhysicalMm(600, 400, dpi.dpiX, dpi.dpiY)?.widthMm).toBeCloseTo(50.8, 1);

    expect(extractImagePhysicalDpi(makePngWithPhys(0, 11811, 11811))).toEqual({});
    expect(extractImagePhysicalDpi(makeJfifJpeg(0, 1, 1))).toEqual({});
    expect(extractImagePhysicalDpi(makeJfifJpeg(1, 300, 300))).toEqual({ dpiX: 300, dpiY: 300 });
    expect(extractImagePhysicalDpi(makeJfifJpeg(2, 100, 100))).toEqual({ dpiX: 254, dpiY: 254 });
  });

  it('computes fit_to_page, shrink_to_fit, and actual_size against asymmetric margins', () => {
    const margins = { leftMm: 4, topMm: 5, rightMm: 8, bottomMm: 10 };
    // Printable A4 portrait = 198 x 282 mm
    const smallFit = computeScaledDrawBoxMm({
      contentWidthMm: 99,
      contentHeightMm: 141,
      basePaperWidthMm: 210,
      basePaperHeightMm: 297,
      orientation: 'portrait',
      scaling: 'fit_to_page',
      portraitMargins: margins,
    });
    expect(smallFit.scaleFactor).toBe(2);
    expect(smallFit.drawWidthMm).toBe(198);
    expect(smallFit.offsetXFromPaperMm).toBe(4);
    expect(smallFit.exceedsPrintableBounds).toBe(false);

    const smallShrink = computeScaledDrawBoxMm({
      contentWidthMm: 100,
      contentHeightMm: 100,
      basePaperWidthMm: 210,
      basePaperHeightMm: 297,
      orientation: 'portrait',
      scaling: 'shrink_to_fit',
      portraitMargins: margins,
    });
    expect(smallShrink.scaleFactor).toBe(1);
    expect(smallShrink.drawWidthMm).toBe(100);

    const largeShrink = computeScaledDrawBoxMm({
      contentWidthMm: 297,
      contentHeightMm: 420,
      basePaperWidthMm: 210,
      basePaperHeightMm: 297,
      orientation: 'auto',
      scaling: 'shrink_to_fit',
      portraitMargins: margins,
    });
    expect(largeShrink.orientation).toBe('portrait');
    expect(largeShrink.scaleFactor).toBeCloseTo(198 / 297, 3);
    expect(largeShrink.exceedsPrintableBounds).toBe(false);

    const oversizedActual = computeScaledDrawBoxMm({
      contentWidthMm: 202,
      contentHeightMm: 200,
      basePaperWidthMm: 210,
      basePaperHeightMm: 297,
      orientation: 'portrait',
      scaling: 'actual_size',
      portraitMargins: margins,
    });
    expect(oversizedActual.scaleFactor).toBe(1);
    expect(oversizedActual.exceedsPrintableBounds).toBe(true);
    expect(rotateMarginsClockwiseForLandscape(margins)).toEqual({
      leftMm: 10,
      topMm: 4,
      rightMm: 5,
      bottomMm: 8,
    });
  });

  it('enforces minimum agent version for strict physical jobs without blocking Auto normal jobs', () => {
    expect(isAgentVersionAtLeast('0.2.6')).toBe(false);
    expect(isAgentVersionAtLeast(MIN_PRINT_SCALING_AGENT_VERSION)).toBe(true);
    expect(isAgentVersionAtLeast('0.3.0')).toBe(true);

    expect(jobRequiresAdvancedScalingAgent({ scaling: 'fit_to_page', orientation: 'auto' })).toBe(
      false
    );
    expect(
      jobRequiresAdvancedScalingAgent({ scaling: 'fit_to_page', orientation: 'portrait' })
    ).toBe(false);
    expect(jobRequiresAdvancedScalingAgent({ scaling: 'shrink_to_fit' })).toBe(true);
    expect(jobRequiresAdvancedScalingAgent({ scaling: 'actual_size' })).toBe(true);
    expect(jobRequiresAdvancedScalingAgent({ isPrecomposedOutput: true })).toBe(true);
  });

  it('keeps Smart Paper Standard Card packing inside hardware printable bounds', () => {
    const margins = { leftMm: 5, topMm: 6, rightMm: 7, bottomMm: 8 };
    const placements = arrangeSmartPaperDocuments(
      210,
      297,
      [
        {
          assetId: 'card_asset_123456',
          pageNumber: 1,
          widthMm: 85.6,
          heightMm: 53.98,
          frameMode: 'standard_card',
        },
      ],
      margins
    );
    expect(placements[0]!.xMm).toBe(5);
    expect(placements[0]!.yMm).toBe(6);

    const ok = validateSmartPaperLayout(
      {
        version: 1,
        paperSize: 'A4',
        paperWidthMm: 210,
        paperHeightMm: 297,
        colorMode: 'color',
        sides: 'single_sided',
        copies: 1,
        sources: [{ assetId: 'card_asset_123456', pageSelection: '1', copies: 1 }],
        placements,
      },
      new Map([['card_asset_123456', 1]]),
      { defaultMargins: margins }
    );
    expect(ok.valid).toBe(true);

    const clipped = validateSmartPaperLayout(
      {
        version: 1,
        paperSize: 'A4',
        paperWidthMm: 210,
        paperHeightMm: 297,
        colorMode: 'color',
        sides: 'single_sided',
        copies: 1,
        sources: [{ assetId: 'card_asset_123456', pageSelection: '1', copies: 1 }],
        placements: [{ ...placements[0]!, xMm: 0, yMm: 0 }],
      },
      new Map([['card_asset_123456', 1]]),
      { defaultMargins: margins }
    );
    expect(clipped.valid).toBe(false);
  });
});
