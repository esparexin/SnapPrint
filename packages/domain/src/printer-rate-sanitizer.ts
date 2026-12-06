import {
  PaperSizeSchema,
  type PrinterPrintMode,
  type SheetPricingRateContract,
  type StudioPrintRatesContract,
} from '@snapprint/contracts';

/**
 * Validates that a printRates map only contains valid PaperSize keys and
 * allowed print mode keys ('black_and_white' | 'color').
 */
export function validatePrinterPrintRatesKeys(printRates: StudioPrintRatesContract): string | null {
  for (const [size, modes] of Object.entries(printRates)) {
    if (!PaperSizeSchema.safeParse(size).success) {
      return `Unsupported paper size '${size}' in printRates.`;
    }
    if (modes && Object.keys(modes).some((m) => m !== 'black_and_white' && m !== 'color')) {
      return 'Print rate modes must be black_and_white or color.';
    }
  }
  return null;
}

/**
 * Normalizes and bounds printer rate matrices to match hardware color/duplex
 * capabilities and the active printMode (SSOT across frontend and backend).
 */
export function sanitizePrinterRates(
  rawRates: StudioPrintRatesContract | undefined,
  isColorSupported: boolean,
  isDuplexSupported: boolean,
  printMode?: PrinterPrintMode
): StudioPrintRatesContract {
  if (!rawRates) return {};
  const mode = printMode ?? (isColorSupported ? 'both' : 'bw_only');
  const allowBw = mode === 'bw_only' || mode === 'both';
  const allowColor = isColorSupported && (mode === 'color_only' || mode === 'both');
  const sanitizedRates: StudioPrintRatesContract = {};

  for (const [size, rates] of Object.entries(rawRates)) {
    if (!rates) continue;
    const rateEntry: Record<string, SheetPricingRateContract> = {};
    if (allowBw && (rates.black_and_white || !allowColor)) {
      const single = rates.black_and_white?.singleSidedMinor ?? 200;
      rateEntry.black_and_white = {
        singleSidedMinor: single,
        doubleSidedMinor: isDuplexSupported
          ? (rates.black_and_white?.doubleSidedMinor ?? 300)
          : single * 2,
      };
    }
    if (allowColor && rates.color) {
      const single = rates.color.singleSidedMinor ?? 1000;
      rateEntry.color = {
        singleSidedMinor: single,
        doubleSidedMinor: isDuplexSupported ? (rates.color.doubleSidedMinor ?? 1800) : single * 2,
      };
    }
    if (rateEntry.black_and_white || rateEntry.color) {
      sanitizedRates[size] = rateEntry;
    }
  }
  return sanitizedRates;
}
