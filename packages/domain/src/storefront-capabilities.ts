import type {
  DocumentPrintConfig,
  PaperSize,
  StudioPrintRatesContract,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import { parsePageRange } from './page-range.js';
import { calculateNUpPrintedFaceCount, normalizePagesPerSheet } from './print-nup-layout.js';

export interface ResolvedPaperSizeCapabilityFlags {
  isBwSupported: boolean;
  isColorSupported: boolean;
  isBwDuplexSupported: boolean;
  isColorDuplexSupported: boolean;
}

/**
 * Resolves per-paper-size B&W, Color, and per-mode Duplex support flags from
 * studio capabilities and pricing rates for storefront option filtering.
 */
export function resolvePaperSizeCapabilityFlags(
  paperSize: PaperSize | undefined,
  capabilities?: StudioPublicCapabilities,
  printRates?: StudioPrintRatesContract
): ResolvedPaperSizeCapabilityFlags {
  const sizeCaps = paperSize ? capabilities?.paperSizeCapabilities?.[paperSize] : undefined;
  const hasBwRate = Boolean(
    paperSize && printRates?.[paperSize]
      ? printRates[paperSize].black_and_white
      : printRates?.A4?.black_and_white
  );
  const hasColorRate = Boolean(
    paperSize && printRates?.[paperSize] ? printRates[paperSize].color : printRates?.A4?.color
  );
  const isBwSupported = sizeCaps
    ? sizeCaps.supportsBw
    : capabilities
      ? capabilities.supportsBlackAndWhite !== false
      : !printRates || hasBwRate;
  const isColorSupported = sizeCaps
    ? sizeCaps.supportsColor
    : Boolean(
        capabilities ? capabilities.supportsColor && (hasColorRate || !printRates) : hasColorRate
      );
  const legacySizeDuplex = sizeCaps
    ? sizeCaps.supportsDuplex
    : Boolean(
        paperSize &&
          capabilities?.supportsDuplex &&
          (capabilities.supportedDuplexSizes?.length === 0 ||
            capabilities.supportedDuplexSizes?.includes(paperSize))
      );
  return {
    isBwSupported,
    isColorSupported,
    isBwDuplexSupported: isBwSupported && (sizeCaps?.supportsBwDuplex ?? legacySizeDuplex),
    isColorDuplexSupported: isColorSupported && (sizeCaps?.supportsColorDuplex ?? legacySizeDuplex),
  };
}

/**
 * Reconciles document print config options (paperSize, colorMode, sides) against
 * effective studio capabilities so unsupported mode/duplex combinations are reset.
 */
export function reconcileDocumentOptionModes(
  config: DocumentPrintConfig,
  effectivePaperSize: PaperSize | undefined,
  isSinglePage: boolean,
  capabilities?: StudioPublicCapabilities,
  printRates?: StudioPrintRatesContract,
  documentPageCount?: number
): DocumentPrintConfig | null {
  if (!effectivePaperSize) return null;
  const base =
    effectivePaperSize !== config.paperSize ? { ...config, paperSize: effectivePaperSize } : config;
  const flags = resolvePaperSizeCapabilityFlags(effectivePaperSize, capabilities, printRates);
  let nextColorMode = base.colorMode;
  if (!flags.isColorSupported && base.colorMode === 'color' && flags.isBwSupported) {
    nextColorMode = 'black_and_white';
  } else if (
    !flags.isBwSupported &&
    base.colorMode === 'black_and_white' &&
    flags.isColorSupported
  ) {
    nextColorMode = 'color';
  }
  const safeDocPages = Math.max(1, documentPageCount ?? (isSinglePage ? 1 : 2));
  const parsedRange = isSinglePage ? null : parsePageRange(base.pageSelection, safeDocPages);
  const selectedPagesCount = isSinglePage
    ? 1
    : parsedRange?.valid
      ? parsedRange.pages.length
      : safeDocPages;
  const curPerSheet = normalizePagesPerSheet(base.pagesPerSheet);
  const nextPerSheet = selectedPagesCount <= 1 ? 1 : curPerSheet;
  const printedFaces = calculateNUpPrintedFaceCount(selectedPagesCount, nextPerSheet);
  const duplexOk =
    !isSinglePage &&
    printedFaces > 1 &&
    (nextColorMode === 'color' ? flags.isColorDuplexSupported : flags.isBwDuplexSupported);
  const nextSides = base.sides === 'double_sided' && !duplexOk ? 'single_sided' : base.sides;
  const perSheetChanged =
    nextPerSheet === 1 ? base.pagesPerSheet !== undefined && base.pagesPerSheet !== 1 : false;
  if (
    effectivePaperSize !== config.paperSize ||
    nextColorMode !== config.colorMode ||
    nextSides !== config.sides ||
    perSheetChanged
  ) {
    return {
      ...base,
      colorMode: nextColorMode,
      sides: nextSides,
      ...(nextPerSheet === 1 && base.pagesPerSheet !== undefined ? { pagesPerSheet: 1 } : {}),
    };
  }
  return null;
}
