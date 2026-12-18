import {
  ColorMode,
  PaperSize,
  PricingTierBreakdown,
  PrintSides,
  QuoteItemBreakdown,
} from '@snapprint/contracts';
import {
  calculatePrintCostPerCopyMinor,
  DEFAULT_DOCUMENT_PRINT_RATES,
  FlexiblePricingMatrix,
  SheetPricingRate,
} from './print-pricing.js';
import { calculateNUpPrintedFaceCount } from './print-nup-layout.js';

export function resolveEffectiveSheetRates(
  rates: FlexiblePricingMatrix | undefined,
  paperSize: PaperSize,
  colorMode: ColorMode
): SheetPricingRate {
  const defaultPaperRates =
    DEFAULT_DOCUMENT_PRINT_RATES[paperSize] || DEFAULT_DOCUMENT_PRINT_RATES.A4;
  const paperRates = rates?.[paperSize] || defaultPaperRates;
  const defaultColorRates = defaultPaperRates[colorMode] || defaultPaperRates.black_and_white;
  const colorRates = paperRates?.[colorMode] || defaultColorRates;
  return {
    singleSidedMinor: colorRates.singleSidedMinor ?? defaultColorRates.singleSidedMinor,
    doubleSidedMinor: colorRates.doubleSidedMinor ?? defaultColorRates.doubleSidedMinor,
    ...(colorRates.firstPrintSingleSidedMinor !== undefined
      ? { firstPrintSingleSidedMinor: colorRates.firstPrintSingleSidedMinor }
      : {}),
    ...(colorRates.firstPrintDoubleSidedMinor !== undefined
      ? { firstPrintDoubleSidedMinor: colorRates.firstPrintDoubleSidedMinor }
      : {}),
  };
}

export function normalizeFirstPrintRateMinor(
  regularMinor: number,
  firstPrintMinor?: number
): number | undefined {
  if (typeof firstPrintMinor !== 'number' || !Number.isFinite(firstPrintMinor)) {
    return undefined;
  }
  return firstPrintMinor > regularMinor ? firstPrintMinor : undefined;
}

export function calculateBillableUnitsBySide(
  selectedPagesCount: number,
  sides: PrintSides,
  copies: number
): { singleSidedUnits: number; doubleSidedUnits: number } {
  if (selectedPagesCount <= 0 || copies <= 0) {
    return { singleSidedUnits: 0, doubleSidedUnits: 0 };
  }
  if (sides !== 'double_sided') {
    return { singleSidedUnits: selectedPagesCount * copies, doubleSidedUnits: 0 };
  }
  const fullDuplexSheets = Math.floor(selectedPagesCount / 2);
  const oddTrailingPages = selectedPagesCount % 2 === 1 ? 1 : 0;
  return {
    singleSidedUnits: oddTrailingPages * copies,
    doubleSidedUnits: fullDuplexSheets * copies,
  };
}

interface TierAccumulator {
  key: string;
  paperSize: PaperSize;
  paperSizeLabel?: string;
  colorMode: ColorMode;
  sides: PrintSides;
  totalUnits: number;
  regularUnitMinor: number;
  normalizedFirstPrintMinor?: number;
  firstItemIndex: number;
}

export interface QuoteItemPricingInput {
  breakdown: QuoteItemBreakdown;
  rates?: FlexiblePricingMatrix;
}

export interface FinalizedOrderPricingResult {
  items: QuoteItemBreakdown[];
  totalSheets: number;
  totalAmountMinor: number;
  pricingBreakdown?: PricingTierBreakdown[];
}

export function applyFirstPrintPricingToQuoteItems(
  entries: readonly QuoteItemPricingInput[]
): FinalizedOrderPricingResult {
  const items: QuoteItemBreakdown[] = [];
  const tiers = new Map<string, TierAccumulator>();
  let totalSheets = 0;

  entries.forEach((entry, itemIndex) => {
    const { breakdown, rates } = entry;
    const sheetRates = resolveEffectiveSheetRates(rates, breakdown.paperSize, breakdown.colorMode);
    const isDuplex = breakdown.sides === 'double_sided';
    const printedFacesCount = calculateNUpPrintedFaceCount(
      breakdown.selectedPagesCount,
      breakdown.pagesPerSheet
    );
    const baseCostPerCopy = calculatePrintCostPerCopyMinor(
      printedFacesCount,
      isDuplex,
      sheetRates.singleSidedMinor,
      sheetRates.doubleSidedMinor
    );
    const baseSubtotal = baseCostPerCopy * breakdown.copies;
    const itemCopy: QuoteItemBreakdown = {
      ...breakdown,
      unitPriceMinor: isDuplex ? sheetRates.doubleSidedMinor : sheetRates.singleSidedMinor,
      subtotalMinor: baseSubtotal,
    };
    items.push(itemCopy);
    totalSheets += itemCopy.sheetsCount * itemCopy.copies;

    const { singleSidedUnits, doubleSidedUnits } = calculateBillableUnitsBySide(
      printedFacesCount,
      itemCopy.sides,
      itemCopy.copies
    );

    const recordUnits = (
      side: PrintSides,
      units: number,
      regularMinor: number,
      rawFirstMinor?: number
    ) => {
      if (units <= 0) return;
      const normalizedFirst = normalizeFirstPrintRateMinor(regularMinor, rawFirstMinor);
      const key = `${itemCopy.paperSize}\0${itemCopy.colorMode}\0${side}\0${regularMinor}\0${normalizedFirst ?? ''}`;
      const existing = tiers.get(key);
      if (existing) {
        existing.totalUnits += units;
        if (!existing.paperSizeLabel && itemCopy.paperSizeLabel) {
          existing.paperSizeLabel = itemCopy.paperSizeLabel;
        }
      } else {
        tiers.set(key, {
          key,
          paperSize: itemCopy.paperSize,
          paperSizeLabel: itemCopy.paperSizeLabel,
          colorMode: itemCopy.colorMode,
          sides: side,
          totalUnits: units,
          regularUnitMinor: regularMinor,
          normalizedFirstPrintMinor: normalizedFirst,
          firstItemIndex: itemIndex,
        });
      }
    };

    recordUnits(
      'double_sided',
      doubleSidedUnits,
      sheetRates.doubleSidedMinor,
      sheetRates.firstPrintDoubleSidedMinor
    );
    recordUnits(
      'single_sided',
      singleSidedUnits,
      sheetRates.singleSidedMinor,
      sheetRates.firstPrintSingleSidedMinor
    );
  });

  const sortedTiers = Array.from(tiers.values()).sort((a, b) => a.key.localeCompare(b.key));
  let hasAnyFirstPrint = false;

  for (const tier of sortedTiers) {
    if (tier.normalizedFirstPrintMinor !== undefined) {
      hasAnyFirstPrint = true;
      const surcharge = tier.normalizedFirstPrintMinor - tier.regularUnitMinor;
      items[tier.firstItemIndex]!.subtotalMinor += surcharge;
    }
  }

  const totalAmountMinor = items.reduce((sum, item) => sum + item.subtotalMinor, 0);

  if (!hasAnyFirstPrint) {
    return { items, totalSheets, totalAmountMinor };
  }

  const pricingBreakdown: PricingTierBreakdown[] = sortedTiers.map((tier) => {
    const hasFirstPrintPricing = tier.normalizedFirstPrintMinor !== undefined;
    const firstPrintUnitMinor = hasFirstPrintPricing
      ? tier.normalizedFirstPrintMinor!
      : tier.regularUnitMinor;
    const additionalUnits = hasFirstPrintPricing ? tier.totalUnits - 1 : tier.totalUnits;
    const additionalSubtotalMinor = additionalUnits * tier.regularUnitMinor;
    const tierSubtotalMinor = hasFirstPrintPricing
      ? firstPrintUnitMinor + additionalSubtotalMinor
      : additionalSubtotalMinor;
    return {
      paperSize: tier.paperSize,
      ...(tier.paperSizeLabel ? { paperSizeLabel: tier.paperSizeLabel } : {}),
      colorMode: tier.colorMode,
      sides: tier.sides,
      totalUnits: tier.totalUnits,
      firstPrintUnitMinor,
      regularUnitMinor: tier.regularUnitMinor,
      additionalUnits,
      additionalSubtotalMinor,
      tierSubtotalMinor,
      hasFirstPrintPricing,
    };
  });

  return { items, totalSheets, totalAmountMinor, pricingBreakdown };
}
