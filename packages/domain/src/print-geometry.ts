import {
  CustomPaperSizeSummary,
  CustomPaperUnit,
  DocumentPrintConfig,
  PaperSize,
  PrintableMarginsMm,
  PrintOrientation,
  PrintScaling,
  STANDARD_PAPER_CATALOGUE,
} from '@snapprint/contracts';

export function convertLengthToMillimetres(value: number, unit: CustomPaperUnit): number {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error('Physical dimensions must be positive finite numbers.');
  }
  const factor = unit === 'in' ? 25.4 : unit === 'cm' ? 10 : 1;
  const result = Math.round(value * factor * 100) / 100;
  if (result > 2000) throw new Error('Physical dimensions exceed 2000 mm.');
  return result;
}

export const ZERO_PRINTABLE_MARGINS_MM: PrintableMarginsMm = Object.freeze({
  topMm: 0,
  rightMm: 0,
  bottomMm: 0,
  leftMm: 0,
});

export function resolveEffectiveOrientation(
  requested: PrintOrientation,
  contentWidth: number,
  contentHeight: number
): 'portrait' | 'landscape' {
  if (requested === 'landscape') return 'landscape';
  if (requested === 'auto' && contentWidth > contentHeight) return 'landscape';
  return 'portrait';
}

export function rotateMarginsClockwiseForLandscape(
  margins: PrintableMarginsMm
): PrintableMarginsMm {
  return {
    leftMm: margins.bottomMm,
    topMm: margins.leftMm,
    rightMm: margins.topMm,
    bottomMm: margins.rightMm,
  };
}

export function getPrintableAreaMm(
  basePaperWidthMm: number,
  basePaperHeightMm: number,
  orientation: 'portrait' | 'landscape',
  portraitMargins: PrintableMarginsMm = ZERO_PRINTABLE_MARGINS_MM
): {
  sheetWidthMm: number;
  sheetHeightMm: number;
  printableWidthMm: number;
  printableHeightMm: number;
  margins: PrintableMarginsMm;
} {
  const shortSide = Math.min(basePaperWidthMm, basePaperHeightMm);
  const longSide = Math.max(basePaperWidthMm, basePaperHeightMm);
  const sheetWidthMm = orientation === 'landscape' ? longSide : shortSide;
  const sheetHeightMm = orientation === 'landscape' ? shortSide : longSide;
  const margins =
    orientation === 'landscape'
      ? rotateMarginsClockwiseForLandscape(portraitMargins)
      : portraitMargins;
  return {
    sheetWidthMm,
    sheetHeightMm,
    printableWidthMm: Math.max(1, sheetWidthMm - margins.leftMm - margins.rightMm),
    printableHeightMm: Math.max(1, sheetHeightMm - margins.topMm - margins.bottomMm),
    margins,
  };
}

export interface ScaledDrawBoxResult {
  orientation: 'portrait' | 'landscape';
  sheetWidthMm: number;
  sheetHeightMm: number;
  scaleFactor: number;
  drawWidthMm: number;
  drawHeightMm: number;
  offsetXFromPaperMm: number;
  offsetYFromPaperMm: number;
  exceedsPrintableBounds: boolean;
}

export function computeScaledDrawBoxMm(input: {
  contentWidthMm: number;
  contentHeightMm: number;
  basePaperWidthMm: number;
  basePaperHeightMm: number;
  orientation: PrintOrientation;
  scaling: PrintScaling;
  portraitMargins?: PrintableMarginsMm;
}): ScaledDrawBoxResult {
  const orientation = resolveEffectiveOrientation(
    input.orientation,
    input.contentWidthMm,
    input.contentHeightMm
  );
  const area = getPrintableAreaMm(
    input.basePaperWidthMm,
    input.basePaperHeightMm,
    orientation,
    input.portraitMargins ?? ZERO_PRINTABLE_MARGINS_MM
  );
  const fitRatio = Math.min(
    area.printableWidthMm / Math.max(0.01, input.contentWidthMm),
    area.printableHeightMm / Math.max(0.01, input.contentHeightMm)
  );
  const scaleFactor =
    input.scaling === 'actual_size'
      ? 1
      : input.scaling === 'shrink_to_fit'
        ? Math.min(1, fitRatio)
        : fitRatio;
  const drawWidthMm = Math.round(input.contentWidthMm * scaleFactor * 100) / 100;
  const drawHeightMm = Math.round(input.contentHeightMm * scaleFactor * 100) / 100;
  const offsetXFromPaperMm =
    Math.round((area.margins.leftMm + (area.printableWidthMm - drawWidthMm) / 2) * 100) / 100;
  const offsetYFromPaperMm =
    Math.round((area.margins.topMm + (area.printableHeightMm - drawHeightMm) / 2) * 100) / 100;
  const eps = 0.05;
  const exceedsPrintableBounds =
    drawWidthMm > area.printableWidthMm + eps || drawHeightMm > area.printableHeightMm + eps;
  return {
    orientation,
    sheetWidthMm: area.sheetWidthMm,
    sheetHeightMm: area.sheetHeightMm,
    scaleFactor,
    drawWidthMm,
    drawHeightMm,
    offsetXFromPaperMm,
    offsetYFromPaperMm,
    exceedsPrintableBounds,
  };
}

export interface PhysicalDimensions {
  widthMm: number;
  heightMm: number;
  widthInches: number;
  heightInches: number;
}

export const PAPER_DIMENSIONS: Record<string, PhysicalDimensions> = Object.fromEntries(
  STANDARD_PAPER_CATALOGUE.map((size) => [
    size.id,
    {
      widthMm: size.widthMm,
      heightMm: size.heightMm,
      widthInches: size.widthIn,
      heightInches: size.heightIn,
    },
  ])
);

export interface FitGeometryResult {
  paperSize: PaperSize;
  paperWidthMm: number;
  paperHeightMm: number;
  scaleFactor: number;
  effectiveWidthMm: number;
  effectiveHeightMm: number;
  orientation: 'portrait' | 'landscape';
}

/**
 * Calculates fit-to-page geometry maintaining aspect ratio without distortion.
 */
export function calculateFitGeometry(
  sourceWidthPx: number,
  sourceHeightPx: number,
  paperSize: PaperSize = 'A4',
  desiredOrientation: PrintOrientation = 'portrait',
  customDimensions?: PhysicalDimensions
): FitGeometryResult {
  const paper = customDimensions || PAPER_DIMENSIONS[paperSize] || PAPER_DIMENSIONS.A4;
  let targetWidth = paper.widthMm;
  let targetHeight = paper.heightMm;

  let orientation: 'portrait' | 'landscape' =
    desiredOrientation === 'landscape' ? 'landscape' : 'portrait';

  if (desiredOrientation === 'auto') {
    orientation = sourceWidthPx > sourceHeightPx ? 'landscape' : 'portrait';
  }

  if (orientation === 'landscape') {
    targetWidth = paper.heightMm;
    targetHeight = paper.widthMm;
  }

  const widthScale = targetWidth / sourceWidthPx;
  const heightScale = targetHeight / sourceHeightPx;
  const scaleFactor = Math.min(widthScale, heightScale);

  const effectiveWidthMm = Math.round(sourceWidthPx * scaleFactor * 100) / 100;
  const effectiveHeightMm = Math.round(sourceHeightPx * scaleFactor * 100) / 100;

  return {
    paperSize,
    paperWidthMm: targetWidth,
    paperHeightMm: targetHeight,
    scaleFactor,
    effectiveWidthMm,
    effectiveHeightMm,
    orientation,
  };
}

export function resolveSmartPaperPaperDimensions(
  config: Pick<DocumentPrintConfig, 'paperSize' | 'orientation'>,
  customPaperSizes?: readonly CustomPaperSizeSummary[]
): { widthMm: number; heightMm: number } | undefined {
  const standard = STANDARD_PAPER_CATALOGUE.find((size) => size.id === config.paperSize);
  const custom = customPaperSizes?.find((size) => size.id === config.paperSize);
  const dimensions =
    standard ??
    (custom && {
      widthMm: convertLengthToMillimetres(custom.width, custom.unit),
      heightMm: convertLengthToMillimetres(custom.height, custom.unit),
    });
  if (!dimensions) return undefined;
  const { sheetWidthMm, sheetHeightMm } = getPrintableAreaMm(
    dimensions.widthMm,
    dimensions.heightMm,
    resolveEffectiveOrientation(config.orientation, 0, 0)
  );
  return { widthMm: sheetWidthMm, heightMm: sheetHeightMm };
}
