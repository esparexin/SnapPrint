import { describe, expect, it } from 'vitest';
import { calculateOrderQuote, FlexiblePricingMatrix } from './print-pricing.js';

describe('First Print Pricing & Rate-Tier-Preserving Aggregation', () => {
  const firstPrintRates = {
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

  const makeItem = (
    assetId: string,
    documentPageCount: number,
    copies = 1,
    sides: 'single_sided' | 'double_sided' = 'single_sided',
    colorMode: 'black_and_white' | 'color' = 'black_and_white',
    rates?: FlexiblePricingMatrix
  ) => ({
    config: {
      assetId,
      paperSize: 'A4' as const,
      colorMode,
      sides,
      orientation: 'portrait' as const,
      scaling: 'fit_to_page' as const,
      pageSelection: 'all',
      copies,
    },
    filename: `${assetId}.pdf`,
    documentPageCount,
    rates,
  });

  it('matches expected single-sided first print schedule (1, 2, 5, 10, 20 units)', () => {
    const expected = [
      [1, 500],
      [2, 700],
      [5, 1300],
      [10, 2300],
      [20, 4300],
    ] as const;
    for (const [pages, total] of expected) {
      const quote = calculateOrderQuote({
        items: [makeItem('asset_sched_12345678', pages)],
        rates: firstPrintRates,
      });
      expect(quote.totalAmountMinor).toBe(total);
      expect(quote.pricingBreakdown).toHaveLength(1);
      expect(quote.pricingBreakdown?.[0]).toMatchObject({
        totalUnits: pages,
        firstPrintUnitMinor: 500,
        regularUnitMinor: 200,
        additionalUnits: pages - 1,
        additionalSubtotalMinor: (pages - 1) * 200,
        tierSubtotalMinor: total,
        hasFirstPrintPricing: true,
      });
    }
  });

  it('prices 5-page duplex with independent single/double first print rates and odd trailing page', () => {
    const quote = calculateOrderQuote({
      items: [makeItem('asset_duplex_123456', 5, 1, 'double_sided')],
      rates: firstPrintRates,
    });
    expect(quote.totalSheets).toBe(3);
    expect(quote.totalAmountMinor).toBe(1700);
    expect(quote.items[0]?.subtotalMinor).toBe(1700);
    expect(quote.pricingBreakdown).toHaveLength(2);
  });

  it('applies first print once across multiple documents and copies in the same rate tier', () => {
    const quote = calculateOrderQuote({
      items: [makeItem('asset_doc_a_1234567', 2, 1), makeItem('asset_doc_b_1234567', 3, 1)],
      rates: firstPrintRates,
    });
    expect(quote.items[0]?.subtotalMinor).toBe(700);
    expect(quote.items[1]?.subtotalMinor).toBe(600);
    expect(quote.totalAmountMinor).toBe(1300);

    const multiCopyQuote = calculateOrderQuote({
      items: [makeItem('asset_doc_c_1234567', 2, 3)],
      rates: firstPrintRates,
    });
    expect(multiCopyQuote.totalAmountMinor).toBe(1500);
  });

  it('handles heterogeneous printer rate tiers (Scenarios A, B, C, D, E) and zero rates', () => {
    const tierA = {
      A4: {
        black_and_white: {
          singleSidedMinor: 200,
          doubleSidedMinor: 400,
          firstPrintSingleSidedMinor: 500,
        },
      },
    };
    const tierB = {
      A4: {
        black_and_white: {
          singleSidedMinor: 300,
          doubleSidedMinor: 600,
          firstPrintSingleSidedMinor: 700,
        },
      },
    };
    const tierUnconfigured = {
      A4: { black_and_white: { singleSidedMinor: 300, doubleSidedMinor: 600 } },
    };

    const scenA = calculateOrderQuote({
      items: [
        {
          ...makeItem('asset_prn_a_1234567', 3, 1, 'single_sided', 'black_and_white', tierA),
          printerId: 'prn_a',
        },
        {
          ...makeItem('asset_prn_b_1234567', 2, 1, 'single_sided', 'black_and_white', tierA),
          printerId: 'prn_b',
        },
      ],
    });
    expect(scenA.totalAmountMinor).toBe(1300);
    expect(scenA.pricingBreakdown).toHaveLength(1);

    const scenB = calculateOrderQuote({
      items: [
        makeItem('asset_prn_a_1234567', 3, 1, 'single_sided', 'black_and_white', tierA),
        makeItem('asset_prn_b_1234567', 2, 1, 'single_sided', 'black_and_white', tierB),
      ],
    });
    expect(scenB.items[0]?.subtotalMinor).toBe(900);
    expect(scenB.items[1]?.subtotalMinor).toBe(1000);
    expect(scenB.totalAmountMinor).toBe(1900);

    const scenC = calculateOrderQuote({
      items: [
        makeItem('asset_prn_a_1234567', 3, 1, 'single_sided', 'black_and_white', tierA),
        makeItem('asset_prn_b_1234567', 2, 1, 'single_sided', 'black_and_white', tierUnconfigured),
      ],
    });
    expect(scenC.items[0]?.subtotalMinor).toBe(900);
    expect(scenC.items[1]?.subtotalMinor).toBe(600);
    expect(scenC.totalAmountMinor).toBe(1500);

    const equalRates = {
      A4: {
        black_and_white: {
          singleSidedMinor: 200,
          doubleSidedMinor: 400,
          firstPrintSingleSidedMinor: 200,
        },
      },
    };
    const scenD = calculateOrderQuote({
      items: [makeItem('asset_eq_12345678', 3, 1, 'single_sided', 'black_and_white', equalRates)],
    });
    expect(scenD.totalAmountMinor).toBe(600);
    expect(scenD.pricingBreakdown).toBeUndefined();

    const scenBReordered = calculateOrderQuote({
      items: [
        makeItem('asset_prn_b_1234567', 2, 1, 'single_sided', 'black_and_white', tierB),
        makeItem('asset_prn_a_1234567', 3, 1, 'single_sided', 'black_and_white', tierA),
      ],
    });
    expect(scenBReordered.totalAmountMinor).toBe(scenB.totalAmountMinor);
    expect(scenBReordered.pricingBreakdown).toEqual(scenB.pricingBreakdown);

    const zeroRates = {
      A4: {
        black_and_white: {
          singleSidedMinor: 0,
          doubleSidedMinor: 0,
          firstPrintSingleSidedMinor: 0,
        },
      },
    };
    const zeroQuote = calculateOrderQuote({
      items: [makeItem('asset_zero_1234567', 3, 1, 'single_sided', 'black_and_white', zeroRates)],
    });
    expect(zeroQuote.totalAmountMinor).toBe(0);
    expect(zeroQuote.pricingBreakdown).toBeUndefined();
  });
});
