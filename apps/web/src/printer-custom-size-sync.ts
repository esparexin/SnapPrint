import {
  CustomPaperSize,
  CustomPaperUnit,
  PaperSize,
  StudioPrintRatesContract,
} from '@snapprint/contracts';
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
  rates: StudioPrintRatesContract
): Promise<{ finalSizes: PaperSize[]; finalRates: StudioPrintRatesContract }> {
  const draftIds = new Set(draftCustomSizes.map((c) => c.id));
  for (const orig of initialCustom) {
    if (!draftIds.has(orig.id)) {
      await deleteCustomPaperSize(studioId, orig.id);
    }
  }

  const idMap = new Map<string, string>();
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
    } else {
      const orig = initialCustom.find((o) => o.id === c.id);
      if (
        orig &&
        (orig.name !== c.name ||
          orig.width !== c.width ||
          orig.height !== c.height ||
          orig.unit !== c.unit)
      ) {
        await updateCustomPaperSize(studioId, c.id, {
          name: c.name,
          width: c.width,
          height: c.height,
          unit: c.unit,
        });
      }
    }
  }

  const finalSizes = sizes.map((s) => (idMap.get(s) ?? s) as PaperSize);
  const finalRates: StudioPrintRatesContract = {};
  for (const [k, v] of Object.entries(rates)) {
    finalRates[idMap.get(k) ?? k] = v;
  }
  return { finalSizes, finalRates };
}

export async function saveFullPrinterConfig(
  studioId: string,
  printer: StudioPrinter,
  initialCustom: readonly CustomPaperSize[],
  draftCustomSizes: readonly CustomPaperSize[],
  sizes: readonly PaperSize[],
  rates: StudioPrintRatesContract
): Promise<void> {
  const { finalSizes, finalRates } = await syncStagedCustomSizes(
    studioId,
    printer.id,
    initialCustom,
    draftCustomSizes,
    sizes,
    rates
  );
  await updatePrinterConfiguration(studioId, printer.id, {
    supportedPaperSizes: finalSizes,
    supportedDuplexSizes: printer.duplexSupport === 'supported' ? finalSizes : [],
    printRates: finalRates,
  });
}
