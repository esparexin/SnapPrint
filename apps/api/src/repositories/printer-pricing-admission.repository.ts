import { Db } from 'mongodb';
import { CustomPaperSize, PaperSize, StudioPrintRatesContract } from '@snapprint/contracts';
import { PricingMatrix, resolveFormatLabel, resolvePrinterForJob } from '@snapprint/domain';
import { listCustomPaperSizes } from './custom-paper-size.repository.js';
import { resolveItemsWithMeta } from './photo-asset.repository.js';
import { StudioPrinterDocument } from './printer.repository.js';
import { getStudioActivePrintersAndCapabilities } from './printer-allowance.repository.js';

function mergeRatesForPrinter(
  studioRates: StudioPrintRatesContract | undefined,
  printer: StudioPrinterDocument | undefined
): StudioPrintRatesContract | undefined {
  if (!printer?.printRates) return studioRates;
  return { ...(studioRates || {}), ...printer.printRates };
}

function buildCustomSummaryList(customSizes: readonly CustomPaperSize[]) {
  return customSizes.map((c) => ({
    id: c.id,
    name: c.name,
    width: c.width,
    height: c.height,
    unit: c.unit,
  }));
}

export async function prepareOrderAdmission<
  T extends { assetId: string; paperSize: string; colorMode: string; sides?: string },
>(
  db: Db,
  studioId: string,
  sessionId: string,
  items: readonly T[],
  studioRates?: StudioPrintRatesContract
): Promise<{
  error?: { status: number; code: string; message: string };
  items?: Array<{
    config: T;
    filename: string;
    documentPageCount: number;
    rates?: PricingMatrix;
    printerId?: string;
    printerName?: string;
    paperSizeLabel?: string;
  }>;
  rates?: StudioPrintRatesContract;
}> {
  const [itemsWithMeta, printerData, customSizes] = await Promise.all([
    resolveItemsWithMeta(db, studioId, sessionId, items),
    getStudioActivePrintersAndCapabilities(db, studioId),
    listCustomPaperSizes(db, studioId),
  ]);
  if (!itemsWithMeta) {
    return { error: { status: 404, code: 'ASSET_NOT_FOUND', message: 'Asset not found.' } };
  }

  const activePrinters = printerData.activePrinters;
  const customSummaries = buildCustomSummaryList(customSizes);

  if (activePrinters.length > 0) {
    const routingCandidates = activePrinters.map((p) => ({
      id: p.id,
      name: p.name,
      role: p.role,
      isColorSupported: p.isColorSupported,
      supportedPaperSizes: p.supportedPaperSizes,
      status: p.status,
      duplexSupport: p.duplexSupport,
      supportedDuplexSizes: p.supportedDuplexSizes,
      deviceId: p.deviceId,
    }));

    const enriched = [];
    for (const item of itemsWithMeta) {
      const route = resolvePrinterForJob({
        colorMode: item.config.colorMode === 'color' ? 'color' : 'bw',
        paperSize: item.config.paperSize as PaperSize,
        sides: item.config.sides === 'double_sided' ? 'double_sided' : 'single_sided',
        printers: routingCandidates,
      });

      if (!route.allowed || !route.selectedPrinter) {
        const code = route.reason || 'NO_PAPER_SIZE_SUPPORT';
        const message =
          code === 'NO_DUPLEX_SUPPORT'
            ? `Double-sided (duplex) printing is not supported for ${resolveFormatLabel(item.config.paperSize, customSummaries)} (${item.config.colorMode}).`
            : code === 'NO_COLOR_SUPPORT'
              ? `Color printing is not supported for ${resolveFormatLabel(item.config.paperSize, customSummaries)}.`
              : `Paper size ${resolveFormatLabel(item.config.paperSize, customSummaries)} is currently disabled or unsupported by active printers.`;
        return { error: { status: 422, code, message } };
      }

      const targetPrinter = activePrinters.find((p) => p.id === route.selectedPrinter!.id);
      const itemRates = mergeRatesForPrinter(studioRates, targetPrinter) as
        | PricingMatrix
        | undefined;
      enriched.push({
        ...item,
        rates: itemRates,
        printerId: targetPrinter?.id,
        printerName: targetPrinter?.name,
        paperSizeLabel: resolveFormatLabel(item.config.paperSize, customSummaries),
      });
    }

    return {
      items: enriched,
      rates: resolveEffectiveStorefrontRates(studioRates, activePrinters),
    };
  }

  return {
    items: itemsWithMeta.map((it) => ({
      ...it,
      paperSizeLabel: resolveFormatLabel(it.config.paperSize, customSummaries),
    })),
    rates: resolveEffectiveStorefrontRates(studioRates, activePrinters),
  };
}

export function resolveEffectiveStorefrontRates(
  studioRates?: StudioPrintRatesContract,
  activePrinters?: StudioPrinterDocument[]
): StudioPrintRatesContract {
  const effective: StudioPrintRatesContract = { ...(studioRates || {}) };
  if (!activePrinters || activePrinters.length === 0) return effective;

  const sorted = [...activePrinters]
    .filter((p) => p.isEnabled !== false)
    .sort((a, b) => {
      const rank = (role: string) => (role === 'standby' ? 1 : 0);
      return rank(a.role) - rank(b.role);
    });

  // Merge standby first, then primary active printers so primary rates take precedence.
  for (const printer of sorted.reverse()) {
    if (!printer.printRates) continue;
    const supported = new Set(printer.supportedPaperSizes || []);
    for (const [size, modes] of Object.entries(printer.printRates)) {
      if (!modes || (supported.size > 0 && !supported.has(size as PaperSize))) continue;
      effective[size] = {
        ...(effective[size] || {}),
        black_and_white: modes.black_and_white ?? effective[size]?.black_and_white,
        ...(printer.isColorSupported && modes.color ? { color: modes.color } : {}),
      };
    }
  }
  return effective;
}
