import {
  CustomPaperSize,
  CustomPaperUnit,
  PaperSize,
  StudioPrintRatesContract,
} from '@snapprint/contracts';
import {
  DEFAULT_DOCUMENT_PRINT_RATES,
  resolveEffectivePrintMode,
  sanitizePrinterRates,
} from '@snapprint/domain';
import { ApiClientError } from './api-client.js';
import {
  createCustomPaperSize,
  deleteCustomPaperSize,
  updateCustomPaperSize,
  updatePrinterConfiguration,
} from './printer-capability-client.js';
import type { StudioPrinter } from './printer-client.js';

export interface CustomSizeDraftValues {
  id?: string;
  name: string;
  width: number;
  height: number;
  unit: CustomPaperUnit;
}

export interface SyncedCustomSizesResult {
  customSizes: CustomPaperSize[];
  finalSizes: PaperSize[];
  finalRates: StudioPrintRatesContract;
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
): { initialRates: StudioPrintRatesContract; initialSizes: PaperSize[] } {
  return {
    initialRates: buildInitialPrinterRates(printer, studioRates),
    initialSizes: printer.supportedPaperSizes?.length ? printer.supportedPaperSizes : ['A4'],
  };
}

export const isPrinterFormDirty = (
  sizes: readonly PaperSize[],
  initialSizes: readonly PaperSize[],
  rates: StudioPrintRatesContract,
  initialRates: StudioPrintRatesContract,
  draftCustom: readonly CustomPaperSize[],
  initialCustom: readonly CustomPaperSize[]
): boolean => {
  const key = (l: readonly PaperSize[]) => [...l].sort().join(',');
  const snap = (l: readonly CustomPaperSize[]) =>
    l.map((c) => `${c.id}:${c.name}:${c.width}:${c.height}:${c.unit}`).join('|');
  return (
    key(sizes) !== key(initialSizes) ||
    JSON.stringify(rates) !== JSON.stringify(initialRates) ||
    snap(draftCustom) !== snap(initialCustom)
  );
};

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
): { customSizes: CustomPaperSize[]; sizes: PaperSize[] } {
  const now = new Date().toISOString();
  if (values.id) {
    return {
      customSizes: prevCustom.map((c) =>
        c.id === values.id ? { ...c, ...values, updatedAt: now } : c
      ),
      sizes: [...prevSizes],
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
  };
}

export async function syncStagedCustomSizes(
  studioId: string,
  printerId: string,
  initialCustom: readonly CustomPaperSize[],
  draftCustomSizes: readonly CustomPaperSize[],
  sizes: readonly PaperSize[],
  rates: StudioPrintRatesContract,
  onSynced?: (result: SyncedCustomSizesResult) => void
): Promise<SyncedCustomSizesResult> {
  const draftIds = new Set(draftCustomSizes.map((c) => c.id));
  const deletedIds = new Set<string>();
  const idMap = new Map<string, string>();
  const updatedById = new Map<string, CustomPaperSize>();
  let mutated = false;

  const buildSnapshot = (): SyncedCustomSizesResult => {
    const customSizes = draftCustomSizes
      .filter((c) => !deletedIds.has(c.id))
      .map((c) => updatedById.get(c.id) ?? c);
    const finalSizes = Array.from(new Set(sizes.map((s) => (idMap.get(s) ?? s) as PaperSize)));
    const finalRates: StudioPrintRatesContract = {};
    for (const [k, v] of Object.entries(rates)) finalRates[idMap.get(k) ?? k] = v;
    return { customSizes, finalSizes, finalRates };
  };

  try {
    for (const c of draftCustomSizes) {
      if (c.id.startsWith('cps_draft_')) {
        const created = await createCustomPaperSize(studioId, {
          printerId,
          name: c.name,
          width: c.width,
          height: c.height,
          unit: c.unit,
        });
        idMap.set(c.id, created.id);
        updatedById.set(c.id, created);
        mutated = true;
      } else {
        const orig = initialCustom.find((o) => o.id === c.id);
        if (
          orig &&
          (orig.name !== c.name ||
            orig.width !== c.width ||
            orig.height !== c.height ||
            orig.unit !== c.unit)
        ) {
          const updated = await updateCustomPaperSize(studioId, c.id, {
            name: c.name,
            width: c.width,
            height: c.height,
            unit: c.unit,
          });
          updatedById.set(c.id, updated);
          mutated = true;
        }
      }
    }

    for (const orig of initialCustom) {
      if (!draftIds.has(orig.id)) {
        try {
          await deleteCustomPaperSize(studioId, orig.id);
        } catch (err) {
          if (!(err instanceof ApiClientError && err.statusCode === 404)) throw err;
        }
        deletedIds.add(orig.id);
        mutated = true;
      }
    }
    return buildSnapshot();
  } finally {
    if (mutated && onSynced) onSynced(buildSnapshot());
  }
}

export async function saveFullPrinterConfig(
  studioId: string,
  printer: StudioPrinter,
  initialCustom: readonly CustomPaperSize[],
  draftCustomSizes: readonly CustomPaperSize[],
  sizes: readonly PaperSize[],
  rates: StudioPrintRatesContract,
  onCustomSizesSynced?: (result: SyncedCustomSizesResult) => void
): Promise<void> {
  const { finalSizes, finalRates } = await syncStagedCustomSizes(
    studioId,
    printer.id,
    initialCustom,
    draftCustomSizes,
    sizes,
    rates,
    onCustomSizesSynced
  );
  const sanitizedRates = sanitizeRatesForPrinter(finalRates, printer);
  await updatePrinterConfiguration(studioId, printer.id, {
    supportedPaperSizes: finalSizes,
    supportedDuplexSizes: printer.duplexSupport === 'supported' ? finalSizes : [],
    printRates: sanitizedRates,
  });
}
