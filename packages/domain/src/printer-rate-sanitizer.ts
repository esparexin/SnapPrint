import {
  PaperSizeSchema,
  StudioPrintRatesSchema,
  type FirstPrintClearTarget,
  type PaperSize,
  type PrinterPrintMode,
  type SheetPricingRateContract,
  type StudioPrintRatesContract,
} from '@snapprint/contracts';
import { DEFAULT_DOCUMENT_PRINT_RATES } from './print-pricing.js';
import { parseRupeesToMinorUnits } from './payment-calculator.js';

export type PrintRateSideField =
  | 'singleSidedMinor'
  | 'doubleSidedMinor'
  | 'firstPrintSingleSidedMinor'
  | 'firstPrintDoubleSidedMinor';

/**
 * Updates a single rate field in a StudioPrintRatesContract matrix using exact minor-unit conversion.
 */
export function updateStudioRateField(params: {
  printRates: StudioPrintRatesContract;
  paperSize: PaperSize;
  mode: 'black_and_white' | 'color';
  field: PrintRateSideField;
  rupees: number | undefined;
  supportsBw?: boolean;
  supportsColor?: boolean;
}): StudioPrintRatesContract {
  const {
    printRates,
    paperSize,
    mode,
    field,
    rupees,
    supportsBw = true,
    supportsColor = true,
  } = params;
  const defaults = DEFAULT_DOCUMENT_PRINT_RATES[paperSize] || DEFAULT_DOCUMENT_PRINT_RATES.A4;
  const existingSize = printRates[paperSize];
  const baseSize: Record<string, SheetPricingRateContract> = existingSize
    ? { ...existingSize }
    : {
        ...(supportsBw ? { black_and_white: { ...defaults.black_and_white } } : {}),
        ...(supportsColor ? { color: { ...defaults.color } } : {}),
      };
  const modeRates = { ...(baseSize[mode] || defaults[mode]) };
  if (rupees === undefined) {
    delete modeRates[field];
  } else {
    const parsed = parseRupeesToMinorUnits(rupees);
    if (!parsed.ok) return printRates;
    modeRates[field] = parsed.minor;
  }
  return { ...printRates, [paperSize]: { ...baseSize, [mode]: modeRates } };
}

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
 * Normalizes legacy null/undefined optional first-print rate fields in persisted
 * printRates documents without discarding valid 0 values.
 */
export function normalizeStudioPrintRates(raw: unknown): StudioPrintRatesContract | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const normalized: StudioPrintRatesContract = {};
  for (const [size, modes] of Object.entries(raw as Record<string, unknown>)) {
    if (!modes || typeof modes !== 'object' || Array.isArray(modes)) continue;
    const modeMap: Record<string, SheetPricingRateContract> = {};
    for (const [mode, rateRaw] of Object.entries(modes as Record<string, unknown>)) {
      if (!rateRaw || typeof rateRaw !== 'object' || Array.isArray(rateRaw)) continue;
      const r = rateRaw as Record<string, unknown>;
      if (typeof r.singleSidedMinor !== 'number' || typeof r.doubleSidedMinor !== 'number') {
        continue;
      }
      const entry: SheetPricingRateContract = {
        singleSidedMinor: r.singleSidedMinor,
        doubleSidedMinor: r.doubleSidedMinor,
      };
      if (typeof r.firstPrintSingleSidedMinor === 'number') {
        entry.firstPrintSingleSidedMinor = r.firstPrintSingleSidedMinor;
      }
      if (typeof r.firstPrintDoubleSidedMinor === 'number') {
        entry.firstPrintDoubleSidedMinor = r.firstPrintDoubleSidedMinor;
      }
      modeMap[mode] = entry;
    }
    if (Object.keys(modeMap).length > 0) {
      normalized[size] = modeMap;
    }
  }
  if (
    Object.keys(normalized).length === 0 &&
    Object.values(raw as Record<string, unknown>).some((v) => typeof v === 'number')
  ) {
    return raw as StudioPrintRatesContract;
  }
  return normalized;
}

export function mergeAndValidatePrintRatesPatch(params: {
  existingRates?: StudioPrintRatesContract;
  incomingRates?: StudioPrintRatesContract;
  clearFirstPrintPrices?: readonly FirstPrintClearTarget[];
}):
  | {
      ok: true;
      rates: StudioPrintRatesContract | undefined;
      clearedTargets: FirstPrintClearTarget[];
    }
  | { ok: false; message: string; issues: unknown[] } {
  const existing = normalizeStudioPrintRates(params.existingRates);
  const clearList = [...(params.clearFirstPrintPrices ?? [])];
  if (params.incomingRates === undefined && clearList.length === 0) {
    return { ok: true, rates: existing, clearedTargets: [] };
  }

  const clearSet = new Set(clearList.map((c) => `${c.paperSize}\0${c.colorMode}\0${c.side}`));
  const base = params.incomingRates ?? existing ?? {};
  const merged: StudioPrintRatesContract = {};

  for (const [size, modes] of Object.entries(base)) {
    if (!modes) continue;
    const modeMap: Record<string, SheetPricingRateContract> = {};
    for (const [mode, incomingRate] of Object.entries(modes)) {
      if (!incomingRate) continue;
      const prevRate = existing?.[size]?.[mode];
      const nextRate: SheetPricingRateContract = {
        singleSidedMinor: incomingRate.singleSidedMinor,
        doubleSidedMinor: incomingRate.doubleSidedMinor,
      };
      const firstSingle = clearSet.has(`${size}\0${mode}\0single_sided`)
        ? undefined
        : (incomingRate.firstPrintSingleSidedMinor ?? prevRate?.firstPrintSingleSidedMinor);
      if (firstSingle !== undefined) nextRate.firstPrintSingleSidedMinor = firstSingle;
      const firstDouble = clearSet.has(`${size}\0${mode}\0double_sided`)
        ? undefined
        : (incomingRate.firstPrintDoubleSidedMinor ?? prevRate?.firstPrintDoubleSidedMinor);
      if (firstDouble !== undefined) nextRate.firstPrintDoubleSidedMinor = firstDouble;
      modeMap[mode] = nextRate;
    }
    if (Object.keys(modeMap).length > 0) merged[size] = modeMap;
  }

  const parsed = StudioPrintRatesSchema.safeParse(merged);
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message || 'Invalid print rate configuration.';
    return { ok: false, message, issues: parsed.error.issues };
  }
  return { ok: true, rates: parsed.data, clearedTargets: clearList };
}

function buildSanitizedColorRate(
  raw: SheetPricingRateContract | undefined,
  defaultSingle: number,
  defaultDouble: number,
  isDuplexSupported: boolean
): SheetPricingRateContract {
  const single = raw?.singleSidedMinor ?? defaultSingle;
  const double = isDuplexSupported ? (raw?.doubleSidedMinor ?? defaultDouble) : single * 2;
  return {
    singleSidedMinor: single,
    doubleSidedMinor: double,
    ...(raw?.firstPrintSingleSidedMinor !== undefined && {
      firstPrintSingleSidedMinor: raw.firstPrintSingleSidedMinor,
    }),
    ...(isDuplexSupported &&
      raw?.firstPrintDoubleSidedMinor !== undefined && {
        firstPrintDoubleSidedMinor: raw.firstPrintDoubleSidedMinor,
      }),
  };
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
      rateEntry.black_and_white = buildSanitizedColorRate(
        rates.black_and_white,
        200,
        300,
        isDuplexSupported
      );
    }
    if (allowColor && rates.color) {
      rateEntry.color = buildSanitizedColorRate(rates.color, 1000, 1800, isDuplexSupported);
    }
    if (rateEntry.black_and_white || rateEntry.color) sanitizedRates[size] = rateEntry;
  }
  return sanitizedRates;
}
