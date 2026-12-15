import { describe, expect, it } from 'vitest';
import { SmartPaperLayout } from '@snapprint/contracts';
import { DEFAULT_DOCUMENT_PRINT_RATES } from './print-pricing.js';
import { calculateSmartPaperLayoutPricing } from './smart-paper-pricing.js';

function placement(assetId: string, sheetNumber: number, side: 'front' | 'back') {
  return {
    assetId,
    pageNumber: 1,
    sourceCopyNumber: 1,
    sheetNumber,
    side,
    xMm: 0,
    yMm: 0,
    widthMm: 50,
    heightMm: 80,
    rotationDegrees: 0 as const,
    dimensionsConfirmed: true as const,
  };
}

function layout(
  sides: SmartPaperLayout['sides'],
  copies: number,
  placements: SmartPaperLayout['placements']
): SmartPaperLayout {
  return {
    version: 1,
    paperSize: 'A4',
    paperWidthMm: 210,
    paperHeightMm: 297,
    colorMode: 'black_and_white',
    sides,
    copies,
    sources: Array.from(new Set(placements.map((item) => item.assetId))).map((assetId) => ({
      assetId,
      pageSelection: '1',
      copies: 1,
    })),
    placements,
  };
}

describe('Smart Paper layout pricing', () => {
  it('prices final sheets and whole-layout copies', () => {
    const rate = DEFAULT_DOCUMENT_PRINT_RATES.A4.black_and_white.singleSidedMinor;
    const quote = calculateSmartPaperLayoutPricing(
      layout('single_sided', 2, [
        placement('asset_1234567890abcdef', 1, 'front'),
        placement('asset_2234567890abcdef', 2, 'front'),
      ])
    );
    expect(quote.printablePageCount).toBe(2);
    expect(quote.sheetsCount).toBe(2);
    expect(quote.totalSheets).toBe(4);
    expect(quote.subtotalMinor).toBe(4 * rate);
  });

  it('applies the existing duplex rate and odd-page charge to the final layout', () => {
    const rates = DEFAULT_DOCUMENT_PRINT_RATES.A4.black_and_white;
    const quote = calculateSmartPaperLayoutPricing(
      layout('double_sided', 1, [
        placement('asset_1234567890abcdef', 1, 'front'),
        placement('asset_2234567890abcdef', 1, 'back'),
        placement('asset_3234567890abcdef', 2, 'front'),
      ])
    );
    expect(quote.printablePageCount).toBe(3);
    expect(quote.sheetsCount).toBe(2);
    expect(quote.totalSheets).toBe(2);
    expect(quote.subtotalMinor).toBe(rates.doubleSidedMinor + rates.singleSidedMinor);
  });

  it('aggregates compatible groups independently without overwriting unitPriceMinor across mixed groups', () => {
    const bw = DEFAULT_DOCUMENT_PRINT_RATES.A4.black_and_white.singleSidedMinor;
    const color = DEFAULT_DOCUMENT_PRINT_RATES.A4.color.singleSidedMinor;
    const mixed: SmartPaperLayout = {
      version: 1,
      paperSize: 'A4',
      paperWidthMm: 210,
      paperHeightMm: 297,
      colorMode: 'black_and_white',
      sides: 'single_sided',
      copies: 2,
      sources: [
        { assetId: 'asset_1234567890abcdef', pageSelection: '1', copies: 1, groupId: 'g1' },
        { assetId: 'asset_2234567890abcdef', pageSelection: '1', copies: 1, groupId: 'g2' },
      ],
      groups: [
        {
          groupId: 'g1',
          paperSize: 'A4',
          paperWidthMm: 210,
          paperHeightMm: 297,
          colorMode: 'black_and_white',
          sides: 'single_sided',
          sourceAssetIds: ['asset_1234567890abcdef'],
        },
        {
          groupId: 'g2',
          paperSize: 'A4',
          paperWidthMm: 210,
          paperHeightMm: 297,
          colorMode: 'color',
          sides: 'single_sided',
          sourceAssetIds: ['asset_2234567890abcdef'],
        },
      ],
      placements: [
        { ...placement('asset_1234567890abcdef', 1, 'front'), groupId: 'g1' },
        { ...placement('asset_2234567890abcdef', 1, 'front'), groupId: 'g2' },
      ],
    };
    const quote = calculateSmartPaperLayoutPricing(mixed);
    expect(quote.totalSheets).toBe(4);
    expect(quote.subtotalMinor).toBe(2 * (bw + color));
    expect(quote.unitPriceMinor).toBe(0);
  });

  it('applies first print pricing once per rate tier across Smart Paper copies and groups', () => {
    const customRates = {
      A4: {
        black_and_white: {
          singleSidedMinor: 200,
          doubleSidedMinor: 400,
          firstPrintSingleSidedMinor: 500,
          firstPrintDoubleSidedMinor: 800,
        },
        color: {
          singleSidedMinor: 1000,
          doubleSidedMinor: 1800,
          firstPrintSingleSidedMinor: 1500,
        },
      },
    };
    const quote = calculateSmartPaperLayoutPricing(
      layout('single_sided', 2, [
        placement('asset_1234567890abcdef', 1, 'front'),
        placement('asset_2234567890abcdef', 2, 'front'),
      ]),
      customRates
    );
    // 2 sheets * 2 copies = 4 prints: 500 + 3 * 200 = 1100
    expect(quote.totalSheets).toBe(4);
    expect(quote.subtotalMinor).toBe(1100);
  });
});
