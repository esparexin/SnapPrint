import {
  ColorMode,
  DocumentPrintConfig,
  PagesPerSheet,
  PaperSize,
  QuoteItemBreakdown,
  QuoteResponse,
  StudioPrintRatesContract,
} from '@snapprint/contracts';
import { parsePageRange, validateExplicitPageRange } from './page-range.js';
import { calculateNUpPrintedFaceCount, normalizePagesPerSheet } from './print-nup-layout.js';
import {
  applyFirstPrintPricingToQuoteItems,
  resolveEffectiveSheetRates,
} from './first-print-pricing.js';

/**
 * Standard Xerox & Document Print Shop Rates in minor units (paise, 100 paise = 1 INR).
 * Single sided: rate per sheet/page printed.
 * Double sided (duplex): rate per physical sheet (2 pages front/back).
 */
export interface SheetPricingRate {
  singleSidedMinor: number;
  doubleSidedMinor: number;
  firstPrintSingleSidedMinor?: number;
  firstPrintDoubleSidedMinor?: number;
}

export type PricingMatrix = Record<PaperSize, Record<ColorMode, SheetPricingRate>>;
export type FlexiblePricingMatrix = PricingMatrix | StudioPrintRatesContract;

export const DEFAULT_DOCUMENT_PRINT_RATES: PricingMatrix = {
  A4: {
    black_and_white: { singleSidedMinor: 200, doubleSidedMinor: 300 }, // ₹2.00 / ₹3.00
    color: { singleSidedMinor: 1000, doubleSidedMinor: 1800 }, // ₹10.00 / ₹18.00
  },
  A3: {
    black_and_white: { singleSidedMinor: 500, doubleSidedMinor: 800 }, // ₹5.00 / ₹8.00
    color: { singleSidedMinor: 2000, doubleSidedMinor: 3500 }, // ₹20.00 / ₹35.00
  },
  A5: {
    black_and_white: { singleSidedMinor: 150, doubleSidedMinor: 250 }, // ₹1.50 / ₹2.50
    color: { singleSidedMinor: 800, doubleSidedMinor: 1400 }, // ₹8.00 / ₹14.00
  },
  legal: {
    black_and_white: { singleSidedMinor: 250, doubleSidedMinor: 400 }, // ₹2.50 / ₹4.00
    color: { singleSidedMinor: 1200, doubleSidedMinor: 2200 }, // ₹12.00 / ₹22.00
  },
  letter: {
    black_and_white: { singleSidedMinor: 200, doubleSidedMinor: 300 }, // ₹2.00 / ₹3.00
    color: { singleSidedMinor: 1000, doubleSidedMinor: 1800 }, // ₹10.00 / ₹18.00
  },
};

export interface CalculateItemQuoteParams {
  config: DocumentPrintConfig;
  filename: string;
  documentPageCount: number;
  rates?: FlexiblePricingMatrix;
}

export function calculateItemSheetsCount(
  pageSelection: string,
  documentPageCount: number,
  sides: DocumentPrintConfig['sides'],
  rawCopies: number,
  rawPagesPerSheet?: PagesPerSheet | null
) {
  const explicitCheck = validateExplicitPageRange(pageSelection, documentPageCount);
  if (!explicitCheck.valid) throw new Error(explicitCheck.error || 'Invalid page selection range.');
  const rangeResult = parsePageRange(pageSelection, documentPageCount);
  if (!rangeResult.valid) throw new Error(rangeResult.error || 'Invalid page selection range.');
  const selectedPagesCount = rangeResult.pages.length;
  const pagesPerSheet = normalizePagesPerSheet(rawPagesPerSheet);
  const printedFacesCount = calculateNUpPrintedFaceCount(selectedPagesCount, pagesPerSheet);
  const isDuplex = sides === 'double_sided';
  const sheetsCount = isDuplex ? Math.ceil(printedFacesCount / 2) : printedFacesCount;
  const copies = Math.max(1, Math.min(100, rawCopies));
  return { selectedPagesCount, printedFacesCount, pagesPerSheet, sheetsCount, copies, isDuplex };
}

function calculateBaseItemQuote({
  config,
  filename,
  documentPageCount,
  rates = DEFAULT_DOCUMENT_PRINT_RATES,
}: CalculateItemQuoteParams): QuoteItemBreakdown {
  const { selectedPagesCount, printedFacesCount, pagesPerSheet, sheetsCount, copies, isDuplex } =
    calculateItemSheetsCount(
      config.pageSelection,
      documentPageCount,
      config.sides,
      config.copies,
      config.pagesPerSheet
    );
  const colorRates = resolveEffectiveSheetRates(rates, config.paperSize, config.colorMode);
  const unitPriceMinor = isDuplex ? colorRates.doubleSidedMinor : colorRates.singleSidedMinor;
  const costPerCopyMinor = calculatePrintCostPerCopyMinor(
    printedFacesCount,
    isDuplex,
    colorRates.singleSidedMinor,
    colorRates.doubleSidedMinor
  );
  const subtotalMinor = costPerCopyMinor * copies;

  return {
    assetId: config.assetId,
    filename,
    paperSize: config.paperSize,
    colorMode: config.colorMode,
    sides: config.sides,
    orientation: config.orientation,
    scaling: config.scaling,
    pageSelection: config.pageSelection,
    ...(pagesPerSheet > 1 ? { pagesPerSheet } : {}),
    copies,
    documentPageCount,
    selectedPagesCount,
    sheetsCount,
    unitPriceMinor,
    subtotalMinor,
  };
}

export function calculateItemQuote(params: CalculateItemQuoteParams): QuoteItemBreakdown {
  const breakdown = calculateBaseItemQuote(params);
  return applyFirstPrintPricingToQuoteItems([{ breakdown, rates: params.rates }]).items[0]!;
}

export interface CalculateOrderQuoteParams {
  items: Array<{
    config: DocumentPrintConfig;
    filename: string;
    documentPageCount: number;
    rates?: FlexiblePricingMatrix;
    printerId?: string;
    printerName?: string;
    paperSizeLabel?: string;
  }>;
  rates?: FlexiblePricingMatrix;
}

export function calculateOrderQuote({
  items,
  rates = DEFAULT_DOCUMENT_PRINT_RATES,
}: CalculateOrderQuoteParams): QuoteResponse {
  if (items.length === 0) {
    throw new Error('Order must contain at least one document item.');
  }

  const pricingEntries = items.map((item) => {
    const breakdown = calculateBaseItemQuote({
      config: item.config,
      filename: item.filename,
      documentPageCount: item.documentPageCount,
      rates: item.rates ?? rates,
    });
    if (item.printerId) breakdown.printerId = item.printerId;
    if (item.printerName) breakdown.printerName = item.printerName;
    if (item.paperSizeLabel) breakdown.paperSizeLabel = item.paperSizeLabel;
    return { breakdown, rates: item.rates ?? rates };
  });

  const finalized = applyFirstPrintPricingToQuoteItems(pricingEntries);

  return {
    items: finalized.items,
    totalSheets: finalized.totalSheets,
    totalAmountMinor: finalized.totalAmountMinor,
    ...(finalized.pricingBreakdown ? { pricingBreakdown: finalized.pricingBreakdown } : {}),
    currency: 'INR',
    calculatedAt: new Date().toISOString(),
  };
}

/**
 * Calculates per-copy cost following Issue #16 & #81 billing rules:
 * - Single-sided is charged per printed page.
 * - Double-sided is charged per physical sheet (2 pages per sheet).
 * - For an odd page count, the odd final page is charged at single-sided rate.
 */
export function calculatePrintCostPerCopyMinor(
  pagesCount: number,
  isDuplex: boolean,
  singleSidedRate: number,
  doubleSidedRate: number
): number {
  if (pagesCount <= 0) return 0;
  if (!isDuplex) {
    return pagesCount * singleSidedRate;
  }
  const fullDuplexSheets = Math.floor(pagesCount / 2);
  const hasOddPage = pagesCount % 2 === 1;
  return fullDuplexSheets * doubleSidedRate + (hasOddPage ? singleSidedRate : 0);
}

export interface IncompletePricingDetail {
  paperSize: PaperSize;
  colorMode: ColorMode;
  missingSides: ('singleSidedMinor' | 'doubleSidedMinor')[];
}

/**
 * Validates whether a studio's print rate configuration covers all supported paper sizes
 * and active color modes.
 */
export function validateShopPricingMatrix(
  supportedPaperSizes: PaperSize[],
  supportsColor: boolean,
  supportsBlackAndWhite: boolean,
  rates?: Partial<Record<string, Record<string, Partial<SheetPricingRate>>>>
): { isComplete: boolean; missing: IncompletePricingDetail[] } {
  const missing: IncompletePricingDetail[] = [];
  const colorModes: ColorMode[] = [];
  if (supportsBlackAndWhite) colorModes.push('black_and_white');
  if (supportsColor) colorModes.push('color');

  for (const size of supportedPaperSizes) {
    const sizeRates = rates?.[size];
    for (const mode of colorModes) {
      const modeRate = sizeRates?.[mode];
      const missingSides: ('singleSidedMinor' | 'doubleSidedMinor')[] = [];
      if (typeof modeRate?.singleSidedMinor !== 'number' || modeRate.singleSidedMinor < 0) {
        missingSides.push('singleSidedMinor');
      }
      if (typeof modeRate?.doubleSidedMinor !== 'number' || modeRate.doubleSidedMinor < 0) {
        missingSides.push('doubleSidedMinor');
      }
      if (missingSides.length > 0) {
        missing.push({ paperSize: size, colorMode: mode, missingSides });
      }
    }
  }

  return {
    isComplete: missing.length === 0,
    missing,
  };
}
