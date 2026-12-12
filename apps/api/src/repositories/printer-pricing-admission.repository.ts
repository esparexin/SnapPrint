import { Db } from 'mongodb';
import {
  AllowedMimeType,
  CustomPaperSize,
  PaperSize,
  PhotoAsset,
  PrintOrientation,
  PrintScaling,
  StudioPrintRatesContract,
} from '@snapprint/contracts';
import {
  PricingMatrix,
  resolveEffectiveRatesFromFleet,
  resolveFormatLabel,
  resolvePrinterForJob,
} from '@snapprint/domain';
import { resolveAccessibleOrderItems } from './order-asset-admission.repository.js';
import { StudioPrinterDocument } from './printer.repository.js';
import { getStudioActivePrintersAndCapabilities } from './printer-allowance.repository.js';
import {
  AGENT_UPDATE_REQUIRED_MESSAGE,
  validateItemScalingAdmission,
} from './print-scaling-admission.helper.js';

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
  T extends {
    assetId: string;
    paperSize: string;
    colorMode: string;
    sides?: string;
    orientation?: PrintOrientation;
    scaling?: PrintScaling;
  },
>(
  db: Db,
  studioId: string,
  sessionId: string,
  items: readonly T[],
  studioRates?: StudioPrintRatesContract,
  studioCapabilities?: {
    supportsColor?: boolean;
    supportsBlackAndWhite?: boolean;
    supportedPaperSizes?: string[];
    supportsAdvancedScaling?: boolean;
  },
  fleet?: Awaited<ReturnType<typeof getStudioActivePrintersAndCapabilities>>
): Promise<{
  error?: { status: number; code: string; message: string };
  items?: Array<{
    config: T;
    filename: string;
    mimeType: AllowedMimeType;
    documentPageCount: number;
    asset: PhotoAsset;
    hasReliablePhysicalSize?: boolean;
    physicalWidthMm?: number;
    physicalHeightMm?: number;
    rates?: PricingMatrix;
    printerId?: string;
    printerName?: string;
    paperSizeLabel?: string;
  }>;
  rates?: StudioPrintRatesContract;
}> {
  const [admissionItems, printerData] = await Promise.all([
    resolveAccessibleOrderItems(db, studioId, sessionId, items),
    fleet ?? getStudioActivePrintersAndCapabilities(db, studioId),
  ]);
  if (!admissionItems.ok) {
    return { error: admissionItems.error };
  }
  const itemsWithMeta = admissionItems.items;

  const activePrinters = printerData.activePrinters;
  const customSummaries = buildCustomSummaryList(printerData.customSizes);

  if (activePrinters.length > 0) {
    const routingCandidates = activePrinters.map((p) => ({
      id: p.id,
      name: p.name,
      role: p.role,
      isColorSupported: p.isColorSupported,
      printMode: p.printMode,
      isEnabled: p.isEnabled,
      isOsInstalled: p.isOsInstalled,
      supportedPaperSizes: p.supportedPaperSizes,
      status: p.status,
      duplexSupport: p.duplexSupport,
      supportedDuplexSizes: p.supportedDuplexSizes,
      deviceId: p.deviceId,
      agentVersion: p.agentVersion,
      printableMarginsMm: p.printableMarginsMm,
    }));

    const enriched = [];
    for (const item of itemsWithMeta) {
      const route = resolvePrinterForJob({
        colorMode: item.config.colorMode === 'color' ? 'color' : 'bw',
        paperSize: item.config.paperSize as PaperSize,
        sides: item.config.sides === 'double_sided' ? 'double_sided' : 'single_sided',
        scaling: item.config.scaling,
        orientation: item.config.orientation,
        printers: routingCandidates,
      });

      if (!route.allowed || !route.selectedPrinter) {
        const code = route.reason || 'NO_PAPER_SIZE_SUPPORT';
        const label = resolveFormatLabel(item.config.paperSize, customSummaries);
        const message =
          code === 'AGENT_UPDATE_REQUIRED'
            ? AGENT_UPDATE_REQUIRED_MESSAGE
            : code === 'NO_DUPLEX_SUPPORT'
              ? `Double-sided (duplex) printing is not supported for ${label} (${item.config.colorMode}).`
              : code === 'NO_COLOR_SUPPORT'
                ? `Color printing is not supported for ${label}.`
                : code === 'NO_BW_SUPPORT'
                  ? `Black & White printing is not supported for ${label}.`
                  : `Paper size ${label} is currently disabled or unsupported by active printers.`;
        return { error: { status: 422, code, message } };
      }

      const targetPrinter = activePrinters.find((p) => p.id === route.selectedPrinter!.id);
      const scalingErr = validateItemScalingAdmission({
        config: item.config,
        mimeType: item.mimeType,
        hasReliablePhysicalSize: item.hasReliablePhysicalSize,
        physicalWidthMm: item.physicalWidthMm,
        physicalHeightMm: item.physicalHeightMm,
        margins: targetPrinter?.printableMarginsMm,
        customSizes: printerData.customSizes,
      });
      if (scalingErr) return { error: scalingErr };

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

  let effectiveStudioCaps = studioCapabilities;
  if (!effectiveStudioCaps) {
    const studioDoc = await db
      .collection<{
        capabilities?: {
          supportsColor?: boolean;
          supportsBlackAndWhite?: boolean;
          supportedPaperSizes?: string[];
          supportsAdvancedScaling?: boolean;
        };
      }>('studios')
      .findOne({ id: studioId }, { projection: { _id: 0, capabilities: 1 } });
    effectiveStudioCaps = studioDoc?.capabilities;
  }

  for (const item of itemsWithMeta) {
    const scalingErr = validateItemScalingAdmission({
      config: item.config,
      mimeType: item.mimeType,
      hasReliablePhysicalSize: item.hasReliablePhysicalSize,
      physicalWidthMm: item.physicalWidthMm,
      physicalHeightMm: item.physicalHeightMm,
      customSizes: printerData.customSizes,
    });
    if (scalingErr) return { error: scalingErr };
    if (
      effectiveStudioCaps?.supportsAdvancedScaling === false &&
      (item.config.scaling === 'actual_size' || item.config.scaling === 'shrink_to_fit')
    ) {
      return {
        error: {
          status: 422,
          code: 'AGENT_UPDATE_REQUIRED',
          message: AGENT_UPDATE_REQUIRED_MESSAGE,
        },
      };
    }
  }

  if (effectiveStudioCaps) {
    for (const item of itemsWithMeta) {
      if (item.config.colorMode === 'color' && effectiveStudioCaps.supportsColor === false) {
        return {
          error: {
            status: 422,
            code: 'NO_COLOR_SUPPORT',
            message: `Color printing is not supported for ${resolveFormatLabel(item.config.paperSize, customSummaries)}.`,
          },
        };
      }
      if (
        item.config.colorMode !== 'color' &&
        effectiveStudioCaps.supportsBlackAndWhite === false
      ) {
        return {
          error: {
            status: 422,
            code: 'NO_BW_SUPPORT',
            message: `Black & White printing is not supported for ${resolveFormatLabel(item.config.paperSize, customSummaries)}.`,
          },
        };
      }
    }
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
  return resolveEffectiveRatesFromFleet(studioRates, activePrinters ?? []);
}
