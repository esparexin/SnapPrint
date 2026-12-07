import {
  CustomPaperSize,
  MIN_PRINT_SCALING_AGENT_VERSION,
  PrintableMarginsMm,
  PrintOrientation,
  PrintScaling,
  STANDARD_PAPER_CATALOGUE,
} from '@snapprint/contracts';
import {
  convertLengthToMillimetres,
  fitsWithinPrintableBoundsMm,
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
  isSmartPaper?: boolean;
}): { status: number; code: string; message: string } | null {
  const { config, mimeType, hasReliablePhysicalSize, physicalWidthMm, physicalHeightMm } = input;
  const scaling = config.scaling ?? 'fit_to_page';
  if (input.isSmartPaper || scaling === 'fit_to_page') return null;

  if (mimeType && mimeType !== 'application/pdf' && hasReliablePhysicalSize !== true) {
    return {
      status: 422,
      code: 'UNRELIABLE_IMAGE_PHYSICAL_SIZE',
      message:
        'Actual Size and Shrink to Fit require reliable physical DPI metadata for images. Use Fit to Page or Smart Paper Adjustment.',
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

export const AGENT_UPDATE_REQUIRED_MESSAGE = `The connected Windows Print Service must be updated to v${MIN_PRINT_SCALING_AGENT_VERSION}+ for exact scaling and Smart Paper output.`;
