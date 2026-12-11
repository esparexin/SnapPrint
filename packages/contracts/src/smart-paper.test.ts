import { describe, expect, it } from 'vitest';
import { SmartPaperLayoutSchema, STANDARD_CARD_DIMENSIONS_MM } from './smart-paper.js';

describe('Smart Paper contracts', () => {
  it('accepts visual and standard card placements with optional normalized crop', () => {
    const parsed = SmartPaperLayoutSchema.safeParse({
      version: 1,
      paperSize: 'A4',
      paperWidthMm: 210,
      paperHeightMm: 297,
      colorMode: 'black_and_white',
      sides: 'single_sided',
      sources: [
        {
          assetId: 'asset_1234567890abcdef',
          pageSelection: '1',
          copies: 1,
        },
      ],
      placements: [
        {
          assetId: 'asset_1234567890abcdef',
          pageNumber: 1,
          sheetNumber: 1,
          side: 'front',
          xMm: 2,
          yMm: 3,
          widthMm: STANDARD_CARD_DIMENSIONS_MM.widthMm,
          heightMm: STANDARD_CARD_DIMENSIONS_MM.heightMm,
          rotationDegrees: 180,
          frameMode: 'standard_card',
          crop: { xRatio: 0.1, yRatio: 0.1, widthRatio: 0.8, heightRatio: 0.8 },
        },
      ],
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.copies).toBe(1);
      expect(parsed.data.placements[0]?.frameMode).toBe('standard_card');
    }
  });

  it('rejects normalized crop bounds extending beyond source content', () => {
    const parsed = SmartPaperLayoutSchema.safeParse({
      version: 1,
      paperSize: 'A4',
      paperWidthMm: 210,
      paperHeightMm: 297,
      colorMode: 'black_and_white',
      sides: 'single_sided',
      sources: [
        {
          assetId: 'asset_1234567890abcdef',
          pageSelection: '1',
          copies: 1,
        },
      ],
      placements: [
        {
          assetId: 'asset_1234567890abcdef',
          pageNumber: 1,
          sheetNumber: 1,
          side: 'front',
          xMm: 0,
          yMm: 0,
          widthMm: 85.6,
          heightMm: 53.98,
          crop: { xRatio: 0.5, yRatio: 0, widthRatio: 0.6, heightRatio: 1 },
        },
      ],
    });

    expect(parsed.success).toBe(false);
  });
});
