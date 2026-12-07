import { describe, expect, it } from 'vitest';
import { SmartPaperLayoutSchema } from './smart-paper.js';

describe('Smart Paper contracts', () => {
  it('accepts a dimension-confirmed layout with custom placement geometry', () => {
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
          widthMm: 50,
          heightMm: 80,
          dimensionsConfirmed: true,
        },
      ],
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.copies).toBe(1);
  });

  it('requires explicit physical dimension confirmation', () => {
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
          widthMm: 50,
          heightMm: 80,
        },
      ],
    });

    expect(parsed.success).toBe(false);
  });
});
