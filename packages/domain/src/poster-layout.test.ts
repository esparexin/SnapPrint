import { describe, expect, it } from 'vitest';
import {
  PLATFORM_BRANDING,
  POSTER_PAPER_CATALOGUE,
  STANDARD_PAPER_CATALOGUE,
} from '@snapprint/contracts';
import {
  computePosterLayoutModel,
  DEFAULT_POSTER_ORIENTATION,
  DEFAULT_POSTER_PAPER_ID,
  DEFAULT_POSTER_THEME_ID,
  getAvailablePosterSheetTargets,
  planPosterSheetTiling,
  POSTER_TELUGU_CONTENT,
  POSTER_THEMES,
  PosterRectMm,
} from './index.js';

function rectsOverlap(a: PosterRectMm, b: PosterRectMm): boolean {
  const eps = 0.01;
  return (
    a.xMm < b.xMm + b.widthMm - eps &&
    a.xMm + a.widthMm > b.xMm + eps &&
    a.yMm < b.yMm + b.heightMm - eps &&
    a.yMm + a.heightMm > b.yMm + eps
  );
}

describe('QR Poster SSOT Registry, Themes, Layout & Multi-Up Tiling', () => {
  it('reuses STANDARD_PAPER_CATALOGUE dimensions without duplication and covers all required series', () => {
    for (const std of STANDARD_PAPER_CATALOGUE) {
      const match = POSTER_PAPER_CATALOGUE.find((item) => item.id === std.id);
      expect(match).toBeDefined();
      expect(match?.widthMm).toBe(std.widthMm);
      expect(match?.heightMm).toBe(std.heightMm);
    }

    const ids = new Set(POSTER_PAPER_CATALOGUE.map((item) => item.id));
    for (let i = 0; i <= 10; i++) {
      expect(ids.has(`A${i}`)).toBe(true);
      expect(ids.has(`B${i}`)).toBe(true);
      expect(ids.has(`JIS_B${i}`)).toBe(true);
    }
    for (const id of [
      'ANSI_A',
      'ANSI_B',
      'ANSI_C',
      'ANSI_D',
      'ANSI_E',
      'letter',
      'legal',
      'executive',
      'tabloid',
      '4x6',
      '5x7',
      '6x8',
      '8x10',
      '8x12',
      '12x18',
      'sticker_50x50',
      'sticker_75x75',
      'sticker_100x100',
      'label_75x100',
      'label_100x150',
      'qr_small',
      'qr_medium',
      'qr_large',
    ]) {
      expect(ids.has(id)).toBe(true);
    }
  });

  it('defines default configuration, 6 colour themes with pure black-on-white QR, and approved Telugu copy', () => {
    expect(DEFAULT_POSTER_PAPER_ID).toBe('A4');
    expect(DEFAULT_POSTER_ORIENTATION).toBe('portrait');
    expect(DEFAULT_POSTER_THEME_ID).toBe('royal_blue');
    expect(POSTER_THEMES.map((t) => t.id)).toEqual([
      'royal_blue',
      'emerald_green',
      'premium_orange',
      'purple',
      'red',
      'classic_bw',
    ]);
    for (const theme of POSTER_THEMES) {
      expect(theme.canvasBg).toBe('#ffffff');
      expect(theme.qrColor).toBe('#000000');
      expect(theme.qrBg).toBe('#ffffff');
    }

    expect(POSTER_TELUGU_CONTENT.headline).toBe('ప్రింట్ కావాలా?');
    expect(POSTER_TELUGU_CONTENT.subheadline).toBe('మీ మొబైల్ నుంచే ప్రింట్ చేయండి');
    expect(POSTER_TELUGU_CONTENT.scanLabel).toBe('ఇక్కడ స్కాన్ చేయండి');
    expect(POSTER_TELUGU_CONTENT.supportedFormats).toBe('ఫోటోలు • PDF • డాక్యుమెంట్లు');
    expect(POSTER_TELUGU_CONTENT.footerBrandName).toBe(PLATFORM_BRANDING.parentBrand);
    expect(POSTER_TELUGU_CONTENT.supportContact).toBe('9030787819 | 9032467009');
    expect(JSON.stringify(POSTER_TELUGU_CONTENT)).not.toContain('snap.palnadu.dev');
  });

  it('computes non-overlapping portrait and landscape layouts where QR is the largest body element', () => {
    for (const paper of POSTER_PAPER_CATALOGUE) {
      for (const orientation of ['portrait', 'landscape'] as const) {
        const model = computePosterLayoutModel({
          paperId: paper.id,
          orientation,
          shopName: 'Sri Lakshmi Digital Color Xerox & Print Hub',
        });
        expect(model.isValid).toBe(true);
        const zones = [
          model.headerRect,
          model.pitchRect,
          model.qrBoxRect,
          model.scanRect,
          model.footerRect,
        ];
        for (const z of zones) {
          expect(z.xMm).toBeGreaterThanOrEqual(-0.01);
          expect(z.yMm).toBeGreaterThanOrEqual(-0.01);
          expect(z.xMm + z.widthMm).toBeLessThanOrEqual(model.sheetWidthMm + 0.05);
          expect(z.yMm + z.heightMm).toBeLessThanOrEqual(model.sheetHeightMm + 0.05);
        }
        for (let i = 0; i < zones.length; i++) {
          for (let j = i + 1; j < zones.length; j++) {
            expect(rectsOverlap(zones[i]!, zones[j]!)).toBe(false);
          }
        }
        const qrArea = model.qrBoxRect.widthMm * model.qrBoxRect.heightMm;
        const pitchArea = model.pitchRect.widthMm * model.pitchRect.heightMm;
        const scanArea = model.scanRect.widthMm * model.scanRect.heightMm;
        expect(qrArea).toBeGreaterThan(pitchArea);
        expect(qrArea).toBeGreaterThan(scanArea);
      }
    }
  });

  it('validates custom dimensions, flags tiny formats, and wraps short and long shop names', () => {
    const validCustom = computePosterLayoutModel({
      paperId: 'custom',
      orientation: 'landscape',
      shopName: 'Sri Sai Prints',
      custom: { width: 12, height: 18, unit: 'in' },
    });
    expect(validCustom.isValid).toBe(true);
    expect(validCustom.sheetWidthMm).toBeCloseTo(457.2, 1);
    expect(validCustom.sheetHeightMm).toBeCloseTo(304.8, 1);
    expect(validCustom.shopNameLines).toEqual(['Sri Sai Prints']);

    const tooSmall = computePosterLayoutModel({
      paperId: 'custom',
      orientation: 'portrait',
      shopName: 'Mini Shop',
      custom: { width: 15, height: 20, unit: 'mm' },
    });
    expect(tooSmall.isValid).toBe(false);
    expect(tooSmall.errors.length).toBeGreaterThan(0);

    const a10Warning = computePosterLayoutModel({
      paperId: 'A10',
      orientation: 'portrait',
      shopName: 'Sri Venkateswara Super Fast Digital Color Xerox & Lamination Center',
    });
    expect(a10Warning.isValid).toBe(true);
    expect(a10Warning.warnings.length).toBeGreaterThan(0);
    expect(a10Warning.shopNameLines.length).toBeLessThanOrEqual(3);
  });

  it('plans multi-up sheet tiling for small posters onto A4 and A3 without tile overlap', () => {
    const a6Options = getAvailablePosterSheetTargets(105, 148);
    expect(a6Options.some((o) => o.target === 'A4' && o.countPerSheet >= 2)).toBe(true);

    const stickerPlan = planPosterSheetTiling({
      target: 'A4',
      tileWidthMm: 50,
      tileHeightMm: 50,
    });
    expect(stickerPlan.countPerSheet).toBeGreaterThanOrEqual(15);
    expect(stickerPlan.sheetWidthMm).toBe(210);
    expect(stickerPlan.sheetHeightMm).toBe(297);
    for (let i = 0; i < stickerPlan.tiles.length; i++) {
      for (let j = i + 1; j < stickerPlan.tiles.length; j++) {
        expect(rectsOverlap(stickerPlan.tiles[i]!, stickerPlan.tiles[j]!)).toBe(false);
      }
    }
  });
});
