import { describe, expect, it } from 'vitest';
import {
  calculateNUpPrintedFaceCount,
  calculateOrderQuote,
  calculateOrderTotalSheets,
  chunkPagesForNUp,
  planNUpFaceLayout,
  reconcileDocumentOptionModes,
  resolveNUpGrid,
  resolveNUpSheetOrientation,
} from './index.js';

describe('PDF Pages per Sheet (N-up) layout geometry & reconciliation', () => {
  it('chunks ordered selected pages cleanly and computes physical face counts', () => {
    expect(calculateNUpPrintedFaceCount(4, 1)).toBe(4);
    expect(calculateNUpPrintedFaceCount(4, 2)).toBe(2);
    expect(calculateNUpPrintedFaceCount(4, 3)).toBe(2);
    expect(calculateNUpPrintedFaceCount(4, 4)).toBe(1);
    expect(chunkPagesForNUp([1, 3, 5, 7, 9], 3)).toEqual([
      [1, 3, 5],
      [7, 9],
    ]);
  });

  it('uses 2x1/1x2 for 2-up and 2x2 grid for both 3-up (leaving slot 4 empty) and 4-up', () => {
    expect(resolveNUpGrid(1, 'portrait')).toEqual({ cols: 1, rows: 1 });
    expect(resolveNUpGrid(2, 'landscape')).toEqual({ cols: 2, rows: 1 });
    expect(resolveNUpGrid(2, 'portrait')).toEqual({ cols: 1, rows: 2 });
    expect(resolveNUpGrid(3, 'portrait')).toEqual({ cols: 2, rows: 2 });
    expect(resolveNUpGrid(3, 'landscape')).toEqual({ cols: 2, rows: 2 });
    expect(resolveNUpGrid(4, 'portrait')).toEqual({ cols: 2, rows: 2 });
  });

  it('chooses auto sheet orientation that maximizes sub-page cell scale', () => {
    // Portrait A4 pages at 2-up fit best side-by-side on Landscape A4.
    expect(
      resolveNUpSheetOrientation({
        requested: 'auto',
        pagesPerSheet: 2,
        contentWidthMm: 210,
        contentHeightMm: 297,
        basePaperWidthMm: 210,
        basePaperHeightMm: 297,
      })
    ).toBe('landscape');

    // Landscape 16:9 slides at 2-up stack best top-to-bottom on Portrait A4.
    expect(
      resolveNUpSheetOrientation({
        requested: 'auto',
        pagesPerSheet: 2,
        contentWidthMm: 297,
        contentHeightMm: 167,
        basePaperWidthMm: 210,
        basePaperHeightMm: 297,
      })
    ).toBe('portrait');

    // Portrait A4 pages at 3-up/4-up (2x2) fit best on Portrait A4.
    expect(
      resolveNUpSheetOrientation({
        requested: 'auto',
        pagesPerSheet: 3,
        contentWidthMm: 210,
        contentHeightMm: 297,
        basePaperWidthMm: 210,
        basePaperHeightMm: 297,
      })
    ).toBe('portrait');
  });

  it('places 3-up pages into slots 0, 1, 2 of a 2x2 grid leaving slot 3 empty within margins', () => {
    const plan = planNUpFaceLayout({
      pagesPerSheet: 3,
      requestedOrientation: 'portrait',
      pageSizesMm: [
        { widthMm: 210, heightMm: 297 },
        { widthMm: 210, heightMm: 297 },
        { widthMm: 210, heightMm: 297 },
      ],
      basePaperWidthMm: 210,
      basePaperHeightMm: 297,
      portraitMargins: { topMm: 5, rightMm: 5, bottomMm: 5, leftMm: 5 },
      hasReportedMargins: true,
    });

    expect(plan.cols).toBe(2);
    expect(plan.rows).toBe(2);
    expect(plan.slots).toHaveLength(3);
    expect(plan.slots.map((s) => [s.col, s.row])).toEqual([
      [0, 0],
      [1, 0],
      [0, 1],
    ]);
    for (const slot of plan.slots) {
      expect(slot.xMm).toBeGreaterThanOrEqual(5);
      expect(slot.xMm + slot.widthMm).toBeLessThanOrEqual(205.001);
      expect(slot.yMmFromTop).toBeGreaterThanOrEqual(5);
      expect(slot.yMmFromTop + slot.heightMm).toBeLessThanOrEqual(292.001);
    }
  });

  it('reconciles duplex off when N-up collapses a multi-page document to 1 printed face', () => {
    const caps = {
      supportedPaperSizes: ['A4'] as ['A4'],
      supportsBlackAndWhite: true,
      supportsColor: false,
      supportsDuplex: true,
      supportedDuplexSizes: ['A4'] as ['A4'],
    };
    const reconciled4up = reconcileDocumentOptionModes(
      {
        assetId: 'asset_1234567890abcdef',
        paperSize: 'A4',
        colorMode: 'black_and_white',
        sides: 'double_sided',
        orientation: 'auto',
        scaling: 'fit_to_page',
        pageSelection: '1-4',
        pagesPerSheet: 4,
        copies: 1,
      },
      'A4',
      false,
      caps,
      undefined,
      4
    );
    expect(reconciled4up?.sides).toBe('single_sided');

    const kept2up = reconcileDocumentOptionModes(
      {
        assetId: 'asset_1234567890abcdef',
        paperSize: 'A4',
        colorMode: 'black_and_white',
        sides: 'double_sided',
        orientation: 'auto',
        scaling: 'fit_to_page',
        pageSelection: '1-4',
        pagesPerSheet: 2,
        copies: 1,
      },
      'A4',
      false,
      caps,
      undefined,
      4
    );
    expect(kept2up).toBeNull();
  });

  it('prices N-up items per physical printed face and duplex sheet cleanly', () => {
    const baseItem = {
      assetId: 'asset_nup_pricing_1',
      paperSize: 'A4' as const,
      colorMode: 'black_and_white' as const,
      orientation: 'auto' as const,
      scaling: 'fit_to_page' as const,
      pageSelection: '1-5',
      copies: 2,
    };
    const single2up = calculateOrderQuote({
      items: [
        {
          config: { ...baseItem, sides: 'single_sided', pagesPerSheet: 2 },
          filename: 'notes.pdf',
          documentPageCount: 5,
        },
      ],
    });
    expect(single2up.items[0]!.sheetsCount).toBe(3);
    expect(single2up.totalSheets).toBe(6);
    expect(single2up.totalAmountMinor).toBe(1200);

    const duplex2up = calculateOrderQuote({
      items: [
        {
          config: { ...baseItem, sides: 'double_sided', pagesPerSheet: 2 },
          filename: 'notes.pdf',
          documentPageCount: 5,
        },
      ],
    });
    expect(duplex2up.items[0]!.sheetsCount).toBe(2);
    expect(duplex2up.totalSheets).toBe(4);
    expect(duplex2up.totalAmountMinor).toBe(1000);

    const firstPrint4up = calculateOrderQuote({
      items: [
        {
          config: {
            ...baseItem,
            pageSelection: '1-4',
            sides: 'single_sided',
            pagesPerSheet: 4,
            copies: 1,
          },
          filename: 'notes.pdf',
          documentPageCount: 4,
        },
      ],
      rates: {
        A4: {
          black_and_white: {
            singleSidedMinor: 200,
            doubleSidedMinor: 300,
            firstPrintSingleSidedMinor: 500,
          },
          color: { singleSidedMinor: 1000, doubleSidedMinor: 1800 },
        },
      },
    });
    expect(firstPrint4up.totalSheets).toBe(1);
    expect(firstPrint4up.totalAmountMinor).toBe(500);
    expect(
      calculateOrderTotalSheets([
        {
          config: { pageSelection: '1-8', sides: 'single_sided', copies: 1, pagesPerSheet: 4 },
          documentPageCount: 8,
        },
      ])
    ).toBe(2);
  });
});
