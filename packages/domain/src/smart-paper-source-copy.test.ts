import { describe, expect, it } from 'vitest';
import { validateSmartPaperLayout } from './smart-paper-layout-validation.js';

const sourceId = 'asset_1234567890abcdef';
const baseLayout = {
  version: 1 as const,
  paperSize: 'A4' as const,
  paperWidthMm: 210,
  paperHeightMm: 297,
  colorMode: 'black_and_white' as const,
  sides: 'single_sided' as const,
  copies: 1,
  sources: [{ assetId: sourceId, pageSelection: '1', copies: 2 }],
  placements: [
    {
      assetId: sourceId,
      pageNumber: 1,
      sourceCopyNumber: 1,
      sheetNumber: 1,
      side: 'front' as const,
      xMm: 0,
      yMm: 0,
      widthMm: 50,
      heightMm: 80,
      rotationDegrees: 0 as const,
      dimensionsConfirmed: true as const,
    },
  ],
};

describe('Smart Paper source-copy validation', () => {
  it('requires every declared source copy to be placed exactly once', () => {
    const missingCopy = validateSmartPaperLayout(baseLayout, new Map([[sourceId, 1]]));
    expect(missingCopy.valid).toBe(false);
    if (!missingCopy.valid) {
      expect(missingCopy.errors.some((error) => error.message.includes('page copy'))).toBe(true);
    }

    const undeclaredCopy = validateSmartPaperLayout(
      {
        ...baseLayout,
        sources: [{ assetId: sourceId, pageSelection: '1', copies: 1 }],
        placements: [{ ...baseLayout.placements[0], sourceCopyNumber: 2 }],
      },
      new Map([[sourceId, 1]])
    );
    expect(undeclaredCopy.valid).toBe(false);
  });
});
