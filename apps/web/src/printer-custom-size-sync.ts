import type React from 'react';
import {
  CustomPaperSize,
  PaperSize,
  PrinterPrintMode,
  StudioPrintRatesContract,
} from '@snapprint/contracts';
import { resolveEffectivePrintMode } from '@snapprint/domain';
import { ApiClientError } from './api-client.js';
import {
  clearPaperSizesCache,
  createCustomPaperSize,
  deleteCustomPaperSize,
  updateCustomPaperSize,
  updatePrinterConfiguration,
} from './printer-capability-client.js';
import { clearFleetStatusCache, type StudioPrinter } from './printer-client.js';
import {
  computeClearedFirstPrintPrices,
  normalizeRatesForCompare,
  sanitizeRatesForPrinter,
  validatePrintRatesBeforeSave,
} from './printer-config-form-helpers.js';

export * from './printer-config-form-helpers.js';

export function buildFallbackServerSignature(
  sizes: readonly PaperSize[],
  rates: StudioPrintRatesContract
): string {
  return `${[...sizes].sort().join(',')}|${normalizeRatesForCompare(rates)}`;
}

export function buildPrinterFormServerSignature(
  printerId: string,
  initial: {
    initialSizes: readonly PaperSize[];
    initialRates: StudioPrintRatesContract;
    initialPrintMode: PrinterPrintMode;
  },
  customSizes: readonly CustomPaperSize[]
): string {
  const customSnap = customSizes
    .map((c) => `${c.id}:${c.name}:${c.width}:${c.height}:${c.unit}`)
    .join('|');
  return `${printerId}|${initial.initialPrintMode}|${buildFallbackServerSignature(initial.initialSizes, initial.initialRates)}|${customSnap}`;
}

export interface SyncedCustomSizesResult {
  customSizes: CustomPaperSize[];
  finalSizes: PaperSize[];
  finalRates: StudioPrintRatesContract;
}

export async function syncStagedCustomSizes(
  studioId: string,
  printerId: string,
  initialCustom: readonly CustomPaperSize[],
  draftCustomSizes: readonly CustomPaperSize[],
  sizes: readonly PaperSize[],
  rates: StudioPrintRatesContract,
  onSynced?: (result: SyncedCustomSizesResult) => void,
  deferInvalidation = false
): Promise<SyncedCustomSizesResult & { mutated: boolean }> {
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
        const created = await createCustomPaperSize(
          studioId,
          {
            printerId,
            name: c.name,
            width: c.width,
            height: c.height,
            unit: c.unit,
          },
          fetch,
          deferInvalidation
        );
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
          const updated = await updateCustomPaperSize(
            studioId,
            c.id,
            {
              name: c.name,
              width: c.width,
              height: c.height,
              unit: c.unit,
            },
            fetch,
            deferInvalidation
          );
          updatedById.set(c.id, updated);
          mutated = true;
        }
      }
    }

    for (const orig of initialCustom) {
      if (!draftIds.has(orig.id)) {
        try {
          await deleteCustomPaperSize(studioId, orig.id, fetch, deferInvalidation);
        } catch (err) {
          if (!(err instanceof ApiClientError && err.statusCode === 404)) throw err;
        }
        deletedIds.add(orig.id);
        mutated = true;
      }
    }
    return { ...buildSnapshot(), mutated };
  } finally {
    if (mutated && onSynced) onSynced(buildSnapshot());
  }
}

export type PrinterConfigNotice = { kind: 'error' | 'saved'; text: string } | null;

export interface UsePrinterConfigFormArgs {
  studioId: string;
  printer: StudioPrinter;
  customSizes?: CustomPaperSize[];
  studioRates?: StudioPrintRatesContract;
  draftPrintMode?: PrinterPrintMode | null;
  onConfigSaved?: () => void | Promise<void>;
  onDirtyChange?: (dirty: boolean) => void;
  onCloseAfterSave?: () => void;
  saveTriggerRef?: React.MutableRefObject<(() => Promise<boolean>) | null>;
}

export async function savePrinterConfigDraft(params: {
  studioId: string;
  printer: StudioPrinter;
  initialCustom: readonly CustomPaperSize[];
  draftCustomSizes: readonly CustomPaperSize[];
  sizes: readonly PaperSize[];
  rates: StudioPrintRatesContract;
  printMode: PrinterPrintMode;
  onCustomSizesSynced: (result: SyncedCustomSizesResult) => void;
}): Promise<void> {
  return saveFullPrinterConfig(
    params.studioId,
    params.printer,
    params.initialCustom,
    params.draftCustomSizes,
    params.sizes,
    params.rates,
    params.onCustomSizesSynced,
    params.printMode
  );
}

export async function saveFullPrinterConfig(
  studioId: string,
  printer: StudioPrinter,
  initialCustom: readonly CustomPaperSize[],
  draftCustomSizes: readonly CustomPaperSize[],
  sizes: readonly PaperSize[],
  rates: StudioPrintRatesContract,
  onCustomSizesSynced?: (result: SyncedCustomSizesResult) => void,
  printMode?: PrinterPrintMode
): Promise<void> {
  let customSizesMutated = false;
  let configSaved = false;
  try {
    const synced = await syncStagedCustomSizes(
      studioId,
      printer.id,
      initialCustom,
      draftCustomSizes,
      sizes,
      rates,
      onCustomSizesSynced,
      true
    );
    customSizesMutated = synced.mutated;
    const { finalSizes, finalRates } = synced;
    const effectivePrintMode = resolveEffectivePrintMode({
      isColorSupported: printer.isColorSupported,
      printMode: printMode ?? printer.printMode,
    });
    const sanitizedRates = sanitizeRatesForPrinter(finalRates, {
      ...printer,
      printMode: effectivePrintMode,
    });
    const validationErr = validatePrintRatesBeforeSave(sanitizedRates);
    if (validationErr) throw new Error(validationErr);
    const clearFirstPrintPrices = computeClearedFirstPrintPrices(
      printer.printRates,
      sanitizedRates
    );
    await updatePrinterConfiguration(
      studioId,
      printer.id,
      {
        printMode: effectivePrintMode,
        supportedPaperSizes: finalSizes,
        supportedDuplexSizes: printer.duplexSupport === 'supported' ? finalSizes : [],
        printRates: sanitizedRates,
        ...(clearFirstPrintPrices.length > 0 ? { clearFirstPrintPrices } : {}),
      },
      fetch,
      true
    );
    configSaved = true;
  } finally {
    if (customSizesMutated) clearPaperSizesCache(studioId);
    if (customSizesMutated || configSaved) clearFleetStatusCache(studioId);
  }
}
