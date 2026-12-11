import { afterEach, describe, expect, it, vi } from 'vitest';
import { SmartPaperLayout, STANDARD_CARD_DIMENSIONS_MM } from '@snapprint/contracts';
import { computeStandardCardCrop, deriveStandardCardTransform } from '@snapprint/domain';
import { buildSmartPaperLayout } from '../app/s/[slug]/smart-paper-layout-builder';
import { requestPrintQuote } from './order-client.js';

describe('Smart Paper quote client', () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('arranges standard cards at 85.60x53.98mm without shrinking and pairs duplex faces without breaking multi-up packing', () => {
    const assetId = 'asset_smart_paper_123456';
    const crop = computeStandardCardCrop(1600, 1000, 0, 0, 1.5);
    expect(deriveStandardCardTransform(1600, 1000, crop).zoom).toBeCloseTo(1.5, 2);

    const layout = buildSmartPaperLayout(
      [
        {
          assetId,
          paperSize: 'A4',
          colorMode: 'black_and_white',
          sides: 'double_sided',
          orientation: 'portrait',
          scaling: 'fit_to_page',
          pageSelection: '1-2',
          copies: 2,
        },
      ],
      { [assetId]: 2 },
      [],
      {
        combinedAssetIds: new Set([assetId]),
        standardCardAssetIds: new Set([assetId]),
        cropsByAsset: new Map([[assetId, crop]]),
      }
    );

    expect(
      layout.placements.every(
        (p) =>
          p.frameMode === 'standard_card' &&
          p.widthMm === STANDARD_CARD_DIMENSIONS_MM.widthMm &&
          p.heightMm === STANDARD_CARD_DIMENSIONS_MM.heightMm
      )
    ).toBe(true);
    expect(layout.placements).toHaveLength(4);
    expect(layout.placements.every((p) => p.sheetNumber === 1 && p.side === 'front')).toBe(true);
  });

  it('groups compatible combined documents separately from incompatible or unselected documents', () => {
    const bwAsset = 'asset_smart_paper_bw_123456';
    const colorAsset = 'asset_smart_paper_cl_123456';
    const pdfAsset = 'asset_smart_paper_pd_123456';
    const layout = buildSmartPaperLayout(
      [
        {
          assetId: bwAsset,
          paperSize: 'A4',
          colorMode: 'black_and_white',
          sides: 'single_sided',
          orientation: 'portrait',
          scaling: 'fit_to_page',
          pageSelection: '1',
          copies: 1,
        },
        {
          assetId: colorAsset,
          paperSize: 'A4',
          colorMode: 'color',
          sides: 'double_sided',
          orientation: 'portrait',
          scaling: 'fit_to_page',
          pageSelection: '1',
          copies: 1,
        },
        {
          assetId: pdfAsset,
          paperSize: 'A4',
          colorMode: 'black_and_white',
          sides: 'single_sided',
          orientation: 'portrait',
          scaling: 'fit_to_page',
          pageSelection: '1',
          copies: 1,
        },
      ],
      { [bwAsset]: 1, [colorAsset]: 1, [pdfAsset]: 1 },
      [],
      {
        combinedAssetIds: new Set([bwAsset, colorAsset]),
        standardCardAssetIds: new Set([bwAsset, colorAsset]),
      }
    );

    expect(layout.groups).toHaveLength(3);
    expect(layout.groups?.map((g) => g.groupId)).toEqual([
      'cmb_A4_black_and_white_single_sided_portrait',
      'cmb_A4_color_double_sided_portrait',
      `sep_${pdfAsset}`,
    ]);
  });

  it('sends and parses a confirmed Smart Paper layout', async () => {
    const layout: SmartPaperLayout = {
      version: 1,
      paperSize: 'A4',
      paperWidthMm: 210,
      paperHeightMm: 297,
      colorMode: 'black_and_white',
      sides: 'single_sided',
      copies: 1,
      sources: [
        {
          assetId: 'asset_smart_paper_123456',
          pageSelection: '1',
          copies: 1,
        },
      ],
      placements: [
        {
          assetId: 'asset_smart_paper_123456',
          pageNumber: 1,
          sourceCopyNumber: 1,
          sheetNumber: 1,
          side: 'front',
          xMm: 0,
          yMm: 0,
          widthMm: 85.6,
          heightMm: 53.98,
          rotationDegrees: 0,
          frameMode: 'standard_card',
        },
      ],
    };
    const layoutHash = 'a'.repeat(64);
    const response = {
      items: [
        {
          assetId: 'asset_smart_paper_123456',
          filename: 'Smart Paper Layout — Copy 1 — Group 1.pdf',
          paperSize: 'A4',
          colorMode: 'black_and_white',
          sides: 'single_sided',
          orientation: 'portrait',
          scaling: 'actual_size',
          pageSelection: 'all',
          copies: 1,
          documentPageCount: 1,
          selectedPagesCount: 1,
          sheetsCount: 1,
          unitPriceMinor: 200,
          subtotalMinor: 200,
          smartPaperLayoutHash: layoutHash,
        },
      ],
      totalSheets: 1,
      totalAmountMinor: 200,
      currency: 'INR',
      calculatedAt: new Date().toISOString(),
      smartPaperLayout: { layout, layoutHash },
    };
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => response,
    });

    const quote = await requestPrintQuote(
      'paper-shop',
      'session_smart_paper_123456',
      'test-token',
      [
        {
          assetId: 'asset_smart_paper_123456',
          paperSize: 'A4',
          colorMode: 'black_and_white',
          sides: 'single_sided',
          orientation: 'portrait',
          scaling: 'actual_size',
          pageSelection: '1',
          copies: 1,
        },
      ],
      undefined,
      layout
    );

    expect(quote.totalSheets).toBe(1);
    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/quote'),
      expect.objectContaining({ body: expect.stringContaining('"smartPaperLayout"') })
    );
  });
});
