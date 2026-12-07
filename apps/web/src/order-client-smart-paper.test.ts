import { afterEach, describe, expect, it, vi } from 'vitest';
import { SmartPaperLayout } from '@snapprint/contracts';
import { buildSmartPaperLayout } from '../app/s/[slug]/smart-paper-layout-builder';
import { requestPrintQuote } from './order-client.js';

describe('Smart Paper quote client', () => {
  const originalFetch = global.fetch;
  afterEach(() => {
    global.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('fits selected page copies to the chosen paper and pairs duplex sides', () => {
    const assetId = 'asset_smart_paper_123456';
    const layout = buildSmartPaperLayout(
      [
        {
          assetId,
          paperSize: 'A4',
          colorMode: 'black_and_white',
          sides: 'double_sided',
          orientation: 'portrait',
          scaling: 'actual_size',
          pageSelection: '1-2',
          copies: 2,
        },
      ],
      { [assetId]: 2 },
      { [assetId]: { widthMm: '50', heightMm: '50' } },
      { widthMm: 210, heightMm: 297 }
    );

    expect(
      layout.placements.map((placement) => [
        placement.pageNumber,
        placement.sourceCopyNumber,
        placement.sheetNumber,
        placement.side,
        placement.widthMm,
        placement.heightMm,
      ])
    ).toEqual([
      [1, 1, 1, 'front', 50, 50],
      [2, 1, 1, 'back', 50, 50],
      [1, 2, 2, 'front', 50, 50],
      [2, 2, 2, 'back', 50, 50],
    ]);
  });

  it('groups documents with different print settings instead of rejecting them', () => {
    const bwAsset = 'asset_smart_paper_bw_123456';
    const colorAsset = 'asset_smart_paper_cl_123456';
    const layout = buildSmartPaperLayout(
      [
        {
          assetId: bwAsset,
          paperSize: 'A4',
          colorMode: 'black_and_white',
          sides: 'single_sided',
          orientation: 'portrait',
          scaling: 'actual_size',
          pageSelection: '1',
          copies: 1,
        },
        {
          assetId: colorAsset,
          paperSize: 'A4',
          colorMode: 'color',
          sides: 'double_sided',
          orientation: 'portrait',
          scaling: 'actual_size',
          pageSelection: '1',
          copies: 1,
        },
      ],
      { [bwAsset]: 1, [colorAsset]: 1 },
      {
        [bwAsset]: { widthMm: '50', heightMm: '50' },
        [colorAsset]: { widthMm: '60', heightMm: '40' },
      },
      { widthMm: 210, heightMm: 297 }
    );

    expect(layout.groups).toHaveLength(2);
    expect(layout.groups?.map((group) => [group.colorMode, group.sides])).toEqual([
      ['black_and_white', 'single_sided'],
      ['color', 'double_sided'],
    ]);
    expect(layout.placements.map((placement) => placement.groupId)).toEqual([
      'group_A4_black_and_white_single_sided',
      'group_A4_color_double_sided',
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
          widthMm: 80,
          heightMm: 50,
          rotationDegrees: 0,
          dimensionsConfirmed: true,
        },
      ],
    };
    const response = {
      items: [],
      totalSheets: 1,
      totalAmountMinor: 200,
      currency: 'INR',
      calculatedAt: new Date().toISOString(),
    };
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => response,
    });

    await requestPrintQuote(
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

    expect(global.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/quote'),
      expect.objectContaining({ body: expect.stringContaining('"smartPaperLayout"') })
    );
  });
});
