import {
  CustomPaperSize,
  isImageMimeType,
  MIN_PRINT_SCALING_AGENT_VERSION,
  PagesPerSheet,
  PrintableMarginsMm,
  PrintOrientation,
  PrintScaling,
  STANDARD_PAPER_CATALOGUE,
} from '@snapprint/contracts';
import {
  calculateNUpPrintedFaceCount,
  convertLengthToMillimetres,
  fitsWithinPrintableBoundsMm,
  isPdfDocument,
  normalizePagesPerSheet,
  parsePageRange,
  resolveFormatLabel,
} from '@snapprint/domain';

export function resolvePaperDimensionsMm(
  paperSize: string,
  customSizes: readonly CustomPaperSize[]
): { widthMm: number; heightMm: number } {
  const std = STANDARD_PAPER_CATALOGUE.find((s) => s.id === paperSize);
  if (std) return { widthMm: std.widthMm, heightMm: std.heightMm };
  const custom = customSizes.find((c) => c.id === paperSize);
  if (custom) {
    return {
      widthMm: convertLengthToMillimetres(custom.width, custom.unit),
      heightMm: convertLengthToMillimetres(custom.height, custom.unit),
    };
  }
  return { widthMm: 210, heightMm: 297 };
}

export function validateItemScalingAdmission(input: {
  config: {
    paperSize: string;
    orientation?: PrintOrientation;
    scaling?: PrintScaling;
  };
  mimeType?: string;
  hasReliablePhysicalSize?: boolean;
  physicalWidthMm?: number;
  physicalHeightMm?: number;
  margins?: PrintableMarginsMm;
  customSizes: readonly CustomPaperSize[];
}): { status: number; code: string; message: string } | null {
  const { config, mimeType, hasReliablePhysicalSize, physicalWidthMm, physicalHeightMm } = input;
  const scaling = config.scaling ?? 'fit_to_page';
  if (scaling === 'fit_to_page') return null;

  if (mimeType && isImageMimeType(mimeType) && hasReliablePhysicalSize !== true) {
    return {
      status: 422,
      code: 'UNRELIABLE_IMAGE_PHYSICAL_SIZE',
      message:
        'Actual Size and Shrink to Fit require reliable physical DPI metadata for images. Select Fit to Page instead.',
    };
  }

  if (scaling === 'actual_size' && physicalWidthMm && physicalHeightMm && input.margins) {
    const paper = resolvePaperDimensionsMm(config.paperSize, input.customSizes);
    const fits = fitsWithinPrintableBoundsMm({
      contentWidthMm: physicalWidthMm,
      contentHeightMm: physicalHeightMm,
      basePaperWidthMm: paper.widthMm,
      basePaperHeightMm: paper.heightMm,
      orientation: config.orientation ?? 'portrait',
      margins: input.margins,
    });
    if (!fits) {
      const label = resolveFormatLabel(
        config.paperSize,
        input.customSizes.map((c) => ({
          id: c.id,
          name: c.name,
          width: c.width,
          height: c.height,
          unit: c.unit,
        }))
      );
      return {
        status: 422,
        code: 'PRINTABLE_BOUNDS_EXCEEDED',
        message: `Document actual size exceeds the printable bounds of ${label}. Select Shrink to Fit or Fit to Page.`,
      };
    }
  }
  return null;
}

export const AGENT_UPDATE_REQUIRED_MESSAGE = `The connected Windows Print Service must be updated to v${MIN_PRINT_SCALING_AGENT_VERSION}+ for exact scaling and landscape output.`;

export function validateItemNUpAdmission(input: {
  config: {
    sides?: string;
    scaling?: PrintScaling;
    pageSelection?: string;
    pagesPerSheet?: PagesPerSheet;
  };
  filename: string;
  mimeType?: string;
  documentPageCount: number;
}): { status: number; code: string; message: string } | null {
  const perSheet = normalizePagesPerSheet(input.config.pagesPerSheet);
  if (perSheet <= 1) return null;
  if (!isPdfDocument(input.filename, input.mimeType)) {
    return {
      status: 422,
      code: 'PAGES_PER_SHEET_PDF_ONLY',
      message: 'Pages per sheet is supported for multi-page PDF documents only.',
    };
  }
  if (input.config.scaling === 'actual_size') {
    return {
      status: 422,
      code: 'INVALID_NUP_SCALING',
      message: 'Actual Size is not compatible with multiple pages per sheet. Select Fit to Page.',
    };
  }
  const range = parsePageRange(input.config.pageSelection ?? 'all', input.documentPageCount);
  const selectedCount = range.valid ? range.pages.length : input.documentPageCount;
  if (selectedCount < 2) {
    return {
      status: 422,
      code: 'PAGES_PER_SHEET_REQUIRES_MULTIPLE_PAGES',
      message: 'Select at least 2 PDF pages to print multiple pages per sheet.',
    };
  }
  const faces = calculateNUpPrintedFaceCount(selectedCount, perSheet);
  if (input.config.sides === 'double_sided' && faces <= 1) {
    return {
      status: 422,
      code: 'NO_DUPLEX_SUPPORT',
      message: 'Back-to-back printing requires at least 2 printed sheet sides.',
    };
  }
  return null;
}

export function validateScalingAndNUpAdmission(input: {
  config: {
    paperSize: string;
    sides?: string;
    orientation?: PrintOrientation;
    scaling?: PrintScaling;
    pageSelection?: string;
    pagesPerSheet?: PagesPerSheet;
  };
  filename: string;
  mimeType?: string;
  documentPageCount: number;
  hasReliablePhysicalSize?: boolean;
  physicalWidthMm?: number;
  physicalHeightMm?: number;
  margins?: PrintableMarginsMm;
  customSizes: readonly CustomPaperSize[];
}) {
  return (
    validateItemScalingAdmission(input) ??
    validateItemNUpAdmission({
      config: input.config,
      filename: input.filename,
      mimeType: input.mimeType,
      documentPageCount: input.documentPageCount,
    })
  );
}

export function formatRoutingFailureMessage(
  code: string,
  label: string,
  colorMode: string
): string {
  if (code === 'AGENT_UPDATE_REQUIRED') return AGENT_UPDATE_REQUIRED_MESSAGE;
  if (code === 'NO_DUPLEX_SUPPORT')
    return `Double-sided (duplex) printing is not supported for ${label} (${colorMode}).`;
  if (code === 'NO_COLOR_SUPPORT') return `Color printing is not supported for ${label}.`;
  if (code === 'NO_BW_SUPPORT') return `Black & White printing is not supported for ${label}.`;
  return `Paper size ${label} is currently disabled or unsupported by active printers.`;
}

export function mergeRatesForPrinter(
  studioRates: import('@snapprint/contracts').StudioPrintRatesContract | undefined,
  printer: import('./printer.repository.js').StudioPrinterDocument | undefined
): import('@snapprint/contracts').StudioPrintRatesContract | undefined {
  if (!printer?.printRates) return studioRates;
  return { ...(studioRates || {}), ...printer.printRates };
}

export function buildCustomSummaryList(customSizes: readonly CustomPaperSize[]) {
  return customSizes.map((c) => ({
    id: c.id,
    name: c.name,
    width: c.width,
    height: c.height,
    unit: c.unit,
  }));
}
