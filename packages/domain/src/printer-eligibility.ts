import type {
  CanonicalPrinterRole,
  CustomPaperSize,
  PaperSize,
  PaperSizeCapabilityMatrix,
  PrintableMarginsMm,
  PrinterPrintMode,
  PrinterRole,
  PrinterStatus,
  PrintScaling,
  StudioPrintRatesContract,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import { isAgentVersionAtLeast, mergeConservativeMarginsMm } from './printer-scaling-policy.js';

export interface EligiblePrinterLike {
  id: string;
  name: string;
  role: PrinterRole;
  isColorSupported: boolean;
  printMode?: PrinterPrintMode;
  supportedPaperSizes: readonly PaperSize[];
  status: PrinterStatus;
  duplexSupport?: 'supported' | 'unsupported' | 'unknown';
  supportedDuplexSizes?: readonly PaperSize[];
  isEnabled?: boolean;
  isOsInstalled?: boolean;
  deviceId?: string;
  agentVersion?: string;
  printableMarginsMm?: PrintableMarginsMm;
  printRates?: StudioPrintRatesContract;
}

export function normalizePrinterRole(role?: PrinterRole | string | null): CanonicalPrinterRole {
  if (role === 'primary' || role === 'active_bw' || role === 'active_color') {
    return 'primary';
  }
  return 'backup';
}

export function resolveEffectivePrintMode(printer: {
  isColorSupported: boolean;
  printMode?: PrinterPrintMode;
}): PrinterPrintMode {
  if (!printer.isColorSupported) return 'bw_only';
  if (
    printer.printMode === 'bw_only' ||
    printer.printMode === 'color_only' ||
    printer.printMode === 'both'
  ) {
    return printer.printMode;
  }
  return 'both';
}

export function isPrinterHardwareAcceptingJobs(status: PrinterStatus): boolean {
  return status === 'online' || status === 'busy';
}

export function isPrinterEligible(printer: {
  isEnabled?: boolean;
  isOsInstalled?: boolean;
  status: PrinterStatus;
}): boolean {
  return (
    printer.isEnabled !== false &&
    printer.isOsInstalled !== false &&
    isPrinterHardwareAcceptingJobs(printer.status)
  );
}

export function doesPrinterAcceptColorMode(
  printer: {
    isColorSupported: boolean;
    printMode?: PrinterPrintMode;
    role?: PrinterRole | string | null;
  },
  colorMode: 'bw' | 'color' | 'black_and_white'
): boolean {
  const mode = resolveEffectivePrintMode(printer);
  if (colorMode === 'color') {
    return printer.isColorSupported && (mode === 'color_only' || mode === 'both');
  }
  return mode === 'bw_only' || mode === 'both';
}

export function doesPrinterSupportDuplexForSize(
  printer: { duplexSupport?: string; supportedDuplexSizes?: readonly PaperSize[] },
  paperSize: PaperSize
): boolean {
  if (printer.duplexSupport !== 'supported') return false;
  if (printer.supportedDuplexSizes && printer.supportedDuplexSizes.length > 0) {
    return printer.supportedDuplexSizes.includes(paperSize);
  }
  return true;
}

export function computeRoutingTierRank(
  printer: Pick<EligiblePrinterLike, 'role' | 'status' | 'isColorSupported' | 'printMode'>,
  colorMode: 'bw' | 'color'
): number {
  const canonicalRole = normalizePrinterRole(printer.role);
  const roleScore = canonicalRole === 'primary' ? 0 : 10;
  const statusScore = printer.status === 'online' ? 0 : 4;
  const effectiveMode = resolveEffectivePrintMode(printer);
  const specialtyScore =
    colorMode === 'bw'
      ? !printer.isColorSupported || effectiveMode === 'bw_only'
        ? 0
        : 1
      : effectiveMode === 'color_only'
        ? 0
        : 1;
  return roleScore + statusScore + specialtyScore;
}

export function deriveStudioCapabilitiesFromFleet(
  allPrinters: readonly EligiblePrinterLike[],
  allCustomSizes: readonly CustomPaperSize[] = []
): { eligiblePrinters: EligiblePrinterLike[]; capabilities: StudioPublicCapabilities } {
  const eligiblePrinters = allPrinters.filter(isPrinterEligible);
  const enabledCustom = allCustomSizes.filter((c) => c.isEnabled);
  const enabledCustomIds = new Set(enabledCustom.map((c) => c.id));

  const rawSizes = Array.from(
    new Set(eligiblePrinters.flatMap((p) => p.supportedPaperSizes))
  ).filter((s) => !s.startsWith('cps_') || enabledCustomIds.has(s));

  const paperSizeCapabilities: Record<string, PaperSizeCapabilityMatrix> = {};
  for (const size of rawSizes) {
    const printersForSize = eligiblePrinters.filter((p) => p.supportedPaperSizes.includes(size));
    const supportsBw = printersForSize.some((p) => doesPrinterAcceptColorMode(p, 'bw'));
    const supportsColor = printersForSize.some((p) => doesPrinterAcceptColorMode(p, 'color'));
    const supportsBwDuplex = printersForSize.some(
      (p) => doesPrinterAcceptColorMode(p, 'bw') && doesPrinterSupportDuplexForSize(p, size)
    );
    const supportsColorDuplex = printersForSize.some(
      (p) => doesPrinterAcceptColorMode(p, 'color') && doesPrinterSupportDuplexForSize(p, size)
    );
    const sizeMargins = mergeConservativeMarginsMm(
      printersForSize.map((p) => p.printableMarginsMm)
    );
    paperSizeCapabilities[size] = {
      supportsBw,
      supportsColor,
      supportsDuplex: supportsBwDuplex || supportsColorDuplex,
      supportsBwDuplex,
      supportsColorDuplex,
      ...(sizeMargins ? { printableMarginsMm: sizeMargins } : {}),
    };
  }

  const supportsColor = eligiblePrinters.some((p) => doesPrinterAcceptColorMode(p, 'color'));
  const supportsBlackAndWhite = eligiblePrinters.some((p) => doesPrinterAcceptColorMode(p, 'bw'));
  const duplexPrinters = eligiblePrinters.filter((p) => p.duplexSupport === 'supported');
  const supportsDuplex = duplexPrinters.length > 0;
  const supportedDuplexSizes = Array.from(
    new Set(
      duplexPrinters.flatMap((p) =>
        p.supportedDuplexSizes && p.supportedDuplexSizes.length > 0
          ? p.supportedDuplexSizes
          : p.supportedPaperSizes
      )
    )
  ).filter((s) => !s.startsWith('cps_') || enabledCustomIds.has(s));

  const supportedPaperSizes = rawSizes.length > 0 ? rawSizes : ['A4'];
  const customPaperSizes = enabledCustom
    .filter((c) => supportedPaperSizes.includes(c.id) || eligiblePrinters.length === 0)
    .map((c) => ({ id: c.id, name: c.name, width: c.width, height: c.height, unit: c.unit }));
  const supportsAdvancedScaling = eligiblePrinters.some((p) =>
    isAgentVersionAtLeast(p.agentVersion)
  );
  const supportedScalings: PrintScaling[] = supportsAdvancedScaling
    ? ['fit_to_page', 'shrink_to_fit', 'actual_size']
    : ['fit_to_page'];
  const printableMarginsMm = mergeConservativeMarginsMm(
    eligiblePrinters.map((p) => p.printableMarginsMm)
  );

  return {
    eligiblePrinters,
    capabilities: {
      supportsColor,
      supportsBlackAndWhite: eligiblePrinters.length > 0 ? supportsBlackAndWhite : true,
      supportsDuplex,
      supportedDuplexSizes,
      supportedPaperSizes,
      ...(rawSizes.length > 0 ? { paperSizeCapabilities } : {}),
      customPaperSizes,
      supportsAdvancedScaling,
      supportedScalings,
      ...(printableMarginsMm ? { printableMarginsMm } : {}),
    },
  };
}

export function resolveEffectiveRatesFromFleet(
  studioRates: StudioPrintRatesContract | undefined,
  printers: readonly EligiblePrinterLike[]
): StudioPrintRatesContract {
  const effective: StudioPrintRatesContract = { ...(studioRates || {}) };
  const eligible = printers.filter(isPrinterEligible);
  if (eligible.length === 0) return effective;

  const allSizes = Array.from(new Set(eligible.flatMap((p) => p.supportedPaperSizes)));
  for (const size of allSizes) {
    const forSize = eligible.filter((p) => p.supportedPaperSizes.includes(size));
    const bwPrinter = [...forSize]
      .filter((p) => doesPrinterAcceptColorMode(p, 'bw'))
      .sort((a, b) => computeRoutingTierRank(a, 'bw') - computeRoutingTierRank(b, 'bw'))[0];
    const colorPrinter = [...forSize]
      .filter((p) => doesPrinterAcceptColorMode(p, 'color'))
      .sort((a, b) => computeRoutingTierRank(a, 'color') - computeRoutingTierRank(b, 'color'))[0];

    const entry: StudioPrintRatesContract[string] = { ...(effective[size] || {}) };
    if (bwPrinter) {
      const rate =
        bwPrinter.printRates?.[size]?.black_and_white ?? studioRates?.[size]?.black_and_white;
      if (rate) entry.black_and_white = rate;
    } else {
      delete entry.black_and_white;
    }
    if (colorPrinter) {
      const rate = colorPrinter.printRates?.[size]?.color ?? studioRates?.[size]?.color;
      if (rate) entry.color = rate;
    } else {
      delete entry.color;
    }
    if (entry.black_and_white || entry.color) {
      effective[size] = entry;
    }
  }
  return effective;
}
