import {
  CustomPaperSize,
  CustomPaperUnit,
  PaperSize,
  PrinterPrintMode,
  StudioPrintRatesContract,
} from '@snapprint/contracts';
import {
  DEFAULT_DOCUMENT_PRINT_RATES,
  resolveEffectivePrintMode,
  sanitizePrinterRates,
} from '@snapprint/domain';
import type { StudioPrinter } from './printer-client.js';

export interface CustomSizeDraftValues {
  id?: string;
  name: string;
  width: number;
  height: number;
  unit: CustomPaperUnit;
}

export function sanitizeRatesForPrinter(
  rates: StudioPrintRatesContract,
  printer: Pick<StudioPrinter, 'isColorSupported' | 'duplexSupport' | 'printMode'>
): StudioPrintRatesContract {
  return sanitizePrinterRates(
    rates,
    printer.isColorSupported,
    printer.duplexSupport === 'supported',
    resolveEffectivePrintMode(printer)
  );
}

export function buildInitialPrinterRates(
  printer: Pick<StudioPrinter, 'printRates' | 'isColorSupported' | 'duplexSupport' | 'printMode'>,
  studioRates?: StudioPrintRatesContract
): StudioPrintRatesContract {
  return sanitizeRatesForPrinter(
    printer.printRates || studioRates || DEFAULT_DOCUMENT_PRINT_RATES,
    printer
  );
}

export function buildInitialPrinterFormState(
  printer: Pick<
    StudioPrinter,
    'printRates' | 'supportedPaperSizes' | 'isColorSupported' | 'duplexSupport' | 'printMode'
  >,
  studioRates?: StudioPrintRatesContract
): {
  initialPrintMode: PrinterPrintMode;
  initialRates: StudioPrintRatesContract;
  initialSizes: PaperSize[];
} {
  return {
    initialPrintMode: resolveEffectivePrintMode(printer),
    initialRates: buildInitialPrinterRates(printer, studioRates),
    initialSizes: printer.supportedPaperSizes?.length ? printer.supportedPaperSizes : ['A4'],
  };
}

function normalizeRatesForCompare(rates: StudioPrintRatesContract): string {
  const normalized: Record<
    string,
    Record<string, { singleSidedMinor: number; doubleSidedMinor: number }>
  > = {};
  for (const size of Object.keys(rates).sort()) {
    const entry = rates[size];
    if (!entry) continue;
    const out: Record<string, { singleSidedMinor: number; doubleSidedMinor: number }> = {};
    if (entry.black_and_white) {
      out.black_and_white = {
        singleSidedMinor: entry.black_and_white.singleSidedMinor,
        doubleSidedMinor: entry.black_and_white.doubleSidedMinor,
      };
    }
    if (entry.color) {
      out.color = {
        singleSidedMinor: entry.color.singleSidedMinor,
        doubleSidedMinor: entry.color.doubleSidedMinor,
      };
    }
    if (out.black_and_white || out.color) {
      normalized[size] = out;
    }
  }
  return JSON.stringify(normalized);
}

export const isPrinterFormDirty = (
  sizes: readonly PaperSize[],
  initialSizes: readonly PaperSize[],
  rates: StudioPrintRatesContract,
  initialRates: StudioPrintRatesContract,
  draftCustom: readonly CustomPaperSize[],
  initialCustom: readonly CustomPaperSize[],
  printMode?: PrinterPrintMode,
  initialPrintMode?: PrinterPrintMode
): boolean => {
  const key = (l: readonly PaperSize[]) => [...l].sort().join(',');
  const snap = (l: readonly CustomPaperSize[]) =>
    l.map((c) => `${c.id}:${c.name}:${c.width}:${c.height}:${c.unit}`).join('|');
  return (
    key(sizes) !== key(initialSizes) ||
    normalizeRatesForCompare(rates) !== normalizeRatesForCompare(initialRates) ||
    snap(draftCustom) !== snap(initialCustom) ||
    (printMode !== undefined && initialPrintMode !== undefined && printMode !== initialPrintMode)
  );
};

export const hasPrinterFormChanges = (
  draft: {
    sizes: readonly PaperSize[];
    rates: StudioPrintRatesContract;
    customSizes: readonly CustomPaperSize[];
  },
  initial: {
    initialSizes: readonly PaperSize[];
    initialRates: StudioPrintRatesContract;
    initialPrintMode: PrinterPrintMode;
  },
  initialCustom: readonly CustomPaperSize[],
  printMode: PrinterPrintMode
): boolean =>
  isPrinterFormDirty(
    draft.sizes,
    initial.initialSizes,
    draft.rates,
    initial.initialRates,
    draft.customSizes,
    initialCustom,
    printMode,
    initial.initialPrintMode
  );

export function removeCustomSizeDraft(
  id: string,
  prevCustom: readonly CustomPaperSize[],
  prevSizes: readonly PaperSize[],
  prevRates: StudioPrintRatesContract
): {
  customSizes: CustomPaperSize[];
  sizes: PaperSize[];
  rates: StudioPrintRatesContract;
} | null {
  const remaining = prevSizes.filter((s) => s !== id);
  if (remaining.length === 0) return null;
  const nextRates = { ...prevRates };
  if (id in nextRates) delete nextRates[id];
  return {
    customSizes: prevCustom.filter((c) => c.id !== id),
    sizes: remaining,
    rates: nextRates,
  };
}

export function applyCustomSizeDraft(
  studioId: string,
  printerId: string,
  values: CustomSizeDraftValues,
  prevCustom: readonly CustomPaperSize[],
  prevSizes: readonly PaperSize[]
): { customSizes: CustomPaperSize[]; sizes: PaperSize[]; activeSizeId: PaperSize } {
  const now = new Date().toISOString();
  if (values.id) {
    return {
      customSizes: prevCustom.map((c) =>
        c.id === values.id ? { ...c, ...values, updatedAt: now } : c
      ),
      sizes: [...prevSizes],
      activeSizeId: values.id as PaperSize,
    };
  }
  const draftId = `cps_draft_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const newItem: CustomPaperSize = {
    id: draftId,
    studioId,
    printerId,
    name: values.name,
    width: values.width,
    height: values.height,
    unit: values.unit,
    isEnabled: true,
    createdAt: now,
    updatedAt: now,
  };
  return {
    customSizes: [...prevCustom, newItem],
    sizes: prevSizes.includes(draftId as PaperSize)
      ? [...prevSizes]
      : [...prevSizes, draftId as PaperSize],
    activeSizeId: draftId as PaperSize,
  };
}
