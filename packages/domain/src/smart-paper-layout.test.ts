import { describe, expect, it } from 'vitest';
import { convertLengthToMillimetres } from './print-geometry.js';
import { arrangeSmartPaperDocuments } from './smart-paper-layout.js';
import { hashSmartPaperLayout } from './smart-paper-layout-hash.js';
import {
  getSmartPaperPrintablePageCount,
  validateSmartPaperLayout,
} from './smart-paper-layout-validation.js';

const baseLayout = {
  version: 1 as const,
  paperSize: 'A4' as const,
  paperWidthMm: 210,
  paperHeightMm: 297,
  colorMode: 'black_and_white' as const,
  sides: 'single_sided' as const,
  copies: 1,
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

describe('Smart Paper layout domain', () => {
  it('converts approved input units to rounded millimetres', () => {
    expect(convertLengthToMillimetres(2, 'cm')).toBe(20);
    expect(convertLengthToMillimetres(1, 'in')).toBe(25.4);
    expect(() => convertLengthToMillimetres(0, 'mm')).toThrow('positive finite numbers');
    expect(() => convertLengthToMillimetres(100, 'in')).toThrow('exceed 2000 mm');
  });

  it('arranges confirmed independent documents deterministically with overflow', () => {
    const documents = [
      {
        assetId: 'asset_1234567890abcdef',
        pageNumber: 1,
        widthMm: 60,
        heightMm: 40,
        dimensionsConfirmed: true,
      },
      {
        assetId: 'asset_2234567890abcdef',
        pageNumber: 1,
        widthMm: 60,
        heightMm: 40,
        dimensionsConfirmed: true,
      },
      {
        assetId: 'asset_3234567890abcdef',
        pageNumber: 1,
        widthMm: 60,
        heightMm: 40,
        dimensionsConfirmed: true,
      },
    ];
    const first = arrangeSmartPaperDocuments(100, 80, documents);
    const second = arrangeSmartPaperDocuments(100, 80, documents);
    expect(first).toEqual(second);
    expect(first.map((placement) => [placement.sheetNumber, placement.xMm, placement.yMm])).toEqual(
      [
        [1, 0, 0],
        [1, 60, 0],
        [2, 0, 0],
      ]
    );
  });

  it('rejects unknown sources, missing pages, clipping, overlap and backs on simplex output', () => {
    const sourcePages = new Map([['asset_1234567890abcdef', 1]]);
    expect(validateSmartPaperLayout(baseLayout, sourcePages).valid).toBe(true);

    const unknown = validateSmartPaperLayout(
      {
        ...baseLayout,
        sources: [{ assetId: 'asset_aaaaaaaaaaaaaaaa', pageSelection: '1', copies: 1 }],
        placements: [{ ...baseLayout.placements[0], assetId: 'asset_aaaaaaaaaaaaaaaa' }],
      },
      sourcePages
    );
    expect(unknown.valid).toBe(false);
    if (!unknown.valid) expect(unknown.errors[0]?.code).toBe('UNKNOWN_SOURCE');

    const missingPage = validateSmartPaperLayout(
      { ...baseLayout, placements: [{ ...baseLayout.placements[0], pageNumber: 2 }] },
      sourcePages
    );
    expect(missingPage.valid).toBe(false);
    if (!missingPage.valid) {
      expect(missingPage.errors.some((error) => error.code === 'PAGE_OUT_OF_RANGE')).toBe(true);
    }

    const clipped = validateSmartPaperLayout(
      { ...baseLayout, placements: [{ ...baseLayout.placements[0], xMm: 180 }] },
      sourcePages
    );
    expect(clipped.valid).toBe(false);
    if (!clipped.valid) expect(clipped.errors[0]?.code).toBe('OUT_OF_BOUNDS');

    const overlap = validateSmartPaperLayout(
      {
        ...baseLayout,
        sources: [
          ...baseLayout.sources,
          { assetId: 'asset_2234567890abcdef', pageSelection: '1', copies: 1 },
        ],
        placements: [
          ...baseLayout.placements,
          { ...baseLayout.placements[0], assetId: 'asset_2234567890abcdef' },
        ],
      },
      new Map([...sourcePages, ['asset_2234567890abcdef', 1]])
    );
    expect(overlap.valid).toBe(false);
    if (!overlap.valid) expect(overlap.errors[0]?.code).toBe('OVERLAP');

    const backSide = validateSmartPaperLayout(
      {
        ...baseLayout,
        placements: [{ ...baseLayout.placements[0], side: 'back' }],
      },
      sourcePages
    );
    expect(backSide.valid).toBe(false);
    if (!backSide.valid) expect(backSide.errors[0]?.code).toBe('INVALID_LAYOUT');
  });

  it('hashes an immutable canonical layout and changes when placement geometry changes', () => {
    expect(hashSmartPaperLayout(baseLayout)).toBe(hashSmartPaperLayout(baseLayout));
    expect(
      hashSmartPaperLayout({
        ...baseLayout,
        placements: [{ ...baseLayout.placements[0], xMm: 1 }],
      })
    ).not.toBe(hashSmartPaperLayout(baseLayout));
  });

  it('counts an unpaired final duplex face as the existing odd printable page', () => {
    const layout = {
      ...baseLayout,
      sides: 'double_sided' as const,
      sources: [
        ...baseLayout.sources,
        { assetId: 'asset_2234567890abcdef', pageSelection: '1', copies: 1 },
        { assetId: 'asset_3234567890abcdef', pageSelection: '1', copies: 1 },
      ],
      placements: [
        baseLayout.placements[0],
        {
          ...baseLayout.placements[0],
          assetId: 'asset_2234567890abcdef',
          pageNumber: 1,
          sheetNumber: 1,
          side: 'back' as const,
          xMm: 60,
        },
        {
          ...baseLayout.placements[0],
          assetId: 'asset_3234567890abcdef',
          pageNumber: 1,
          sheetNumber: 2,
          side: 'front' as const,
          xMm: 0,
        },
      ],
    };
    const validation = validateSmartPaperLayout(
      layout,
      new Map([
        ['asset_1234567890abcdef', 1],
        ['asset_2234567890abcdef', 1],
        ['asset_3234567890abcdef', 1],
      ])
    );
    expect(validation.valid).toBe(true);
    expect(getSmartPaperPrintablePageCount(layout)).toBe(3);
  });

  it('arranges standard cards at 85.60x53.98mm without shrinking and rejects invalid card/group metadata', () => {
    const cards = Array.from({ length: 11 }, (_, idx) => ({
      assetId: `asset_${String(idx + 1).padStart(16, '0')}`,
      pageNumber: 1,
      widthMm: 10,
      heightMm: 10,
      frameMode: 'standard_card' as const,
      crop: { xRatio: 0.1, yRatio: 0.1, widthRatio: 0.8, heightRatio: 0.8 },
    }));
    const arranged = arrangeSmartPaperDocuments(210, 297, cards);
    expect(arranged.every((p) => p.widthMm === 85.6 && p.heightMm === 53.98)).toBe(true);
    expect(Math.max(...arranged.map((p) => p.sheetNumber))).toBe(2);

    const shrunkCard = validateSmartPaperLayout(
      {
        ...baseLayout,
        placements: [
          { ...baseLayout.placements[0], frameMode: 'standard_card' as const, widthMm: 60 },
        ],
      },
      new Map([['asset_1234567890abcdef', 1]])
    );
    expect(shrunkCard.valid).toBe(false);

    const badGroup = validateSmartPaperLayout(
      {
        ...baseLayout,
        groups: [
          {
            groupId: 'grp_a',
            paperSize: 'A4' as const,
            paperWidthMm: 210,
            paperHeightMm: 297,
            colorMode: 'black_and_white' as const,
            sides: 'single_sided' as const,
            sourceAssetIds: ['asset_1234567890abcdef'],
          },
        ],
        placements: [{ ...baseLayout.placements[0], groupId: 'grp_missing' }],
      },
      new Map([['asset_1234567890abcdef', 1]])
    );
    expect(badGroup.valid).toBe(false);
  });
});
