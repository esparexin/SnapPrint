import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  PaperSize,
  PrintableMarginsMm,
  PrintScaling,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import {
  chunkPagesForNUp,
  computeScaledDrawBoxMm,
  getPrintableAreaMm,
  isPdfDocument,
  normalizePagesPerSheet,
  PAPER_DIMENSIONS,
  parsePageRange,
  PhysicalDimensions,
  planNUpFaceLayout,
  resolveEffectiveOrientation,
  validateExplicitPageRange,
  ZERO_PRINTABLE_MARGINS_MM,
} from '@snapprint/domain';

export * from './print-preview-labels.js';

export interface SelectedPageNumbersResult {
  pages: number[];
  isValid: boolean;
  isUnconfirmed?: boolean;
  error?: string;
}

export interface BoxPercent {
  leftPct: number;
  topPct: number;
  widthPct: number;
  heightPct: number;
}

export interface PreviewSheetGeometry {
  paperWidthMm: number;
  paperHeightMm: number;
  orientation: 'portrait' | 'landscape';
  paperAspectRatio: number;
  isGrayscale: boolean;
  isActualSize: boolean;
  scaling: PrintScaling;
  drawBoxPct: BoxPercent;
  printableBoxPct: BoxPercent;
  hasReportedMargins: boolean;
  exceedsPrintableBounds: boolean;
  scalingReliable: boolean;
}

export interface PreviewGeometryOptions {
  contentWidthMm?: number;
  contentHeightMm?: number;
  physicalWidthMm?: number;
  physicalHeightMm?: number;
  hasReliablePhysicalSize?: boolean;
  capabilities?: StudioPublicCapabilities;
}

const MM_PER_CM = 10;
const MM_PER_INCH = 25.4;

export function isPdfAsset(filename: string, mimeType?: string | null): boolean {
  return isPdfDocument(filename, mimeType);
}

export function pdfPointsToMm(points: number): number {
  return (points * MM_PER_INCH) / 72;
}

export function resolvePaperPhysicalDimensions(
  paperSize: PaperSize,
  customPaperSizes?: readonly CustomPaperSizeSummary[]
): PhysicalDimensions {
  const custom = customPaperSizes?.find((c) => c.id === paperSize);
  if (custom) {
    const factor = custom.unit === 'cm' ? MM_PER_CM : custom.unit === 'in' ? MM_PER_INCH : 1;
    const w = custom.width * factor;
    const h = custom.height * factor;
    return { widthMm: w, heightMm: h, widthInches: w / MM_PER_INCH, heightInches: h / MM_PER_INCH };
  }
  return PAPER_DIMENSIONS[paperSize] || PAPER_DIMENSIONS.A4;
}

export function resolveSelectedPageNumbers(
  pageSelection: string,
  totalPages: number
): SelectedPageNumbersResult {
  const safeTotal = Math.max(1, totalPages);
  if (safeTotal > 1) {
    const explicit = validateExplicitPageRange(pageSelection, safeTotal);
    if (!explicit.valid) {
      return {
        pages: Array.from({ length: safeTotal }, (_, i) => i + 1),
        isValid: false,
        isUnconfirmed: explicit.isEmpty,
        error: explicit.error,
      };
    }
    return { pages: explicit.pages, isValid: true };
  }
  const res = parsePageRange(pageSelection, safeTotal);
  if (res.valid) return { pages: res.pages, isValid: true };
  return {
    pages: Array.from({ length: safeTotal }, (_, i) => i + 1),
    isValid: false,
    error: res.error,
  };
}

export function resolvePreviewPortraitMargins(
  paperSize: PaperSize,
  capabilities?: StudioPublicCapabilities
): { margins: PrintableMarginsMm; hasReportedMargins: boolean } {
  const reported =
    capabilities?.paperSizeCapabilities?.[paperSize]?.printableMarginsMm ??
    capabilities?.printableMarginsMm;
  return reported
    ? { margins: reported, hasReportedMargins: true }
    : { margins: ZERO_PRINTABLE_MARGINS_MM, hasReportedMargins: false };
}

function toBoxPct(
  leftMm: number,
  topMm: number,
  widthMm: number,
  heightMm: number,
  sheetW: number,
  sheetH: number
): BoxPercent {
  const safeW = Math.max(0.01, sheetW);
  const safeH = Math.max(0.01, sheetH);
  return {
    leftPct: (leftMm / safeW) * 100,
    topPct: (topMm / safeH) * 100,
    widthPct: (widthMm / safeW) * 100,
    heightPct: (heightMm / safeH) * 100,
  };
}

export function resolvePreviewSheetGeometry(
  sourceWidthPx: number,
  sourceHeightPx: number,
  config: DocumentPrintConfig,
  customPaperSizes?: readonly CustomPaperSizeSummary[],
  options?: PreviewGeometryOptions
): PreviewSheetGeometry {
  const safeW = sourceWidthPx > 0 ? sourceWidthPx : 1;
  const safeH = sourceHeightPx > 0 ? sourceHeightPx : 1;
  const paperDims = resolvePaperPhysicalDimensions(config.paperSize, customPaperSizes);
  const { margins, hasReportedMargins } = resolvePreviewPortraitMargins(
    config.paperSize,
    options?.capabilities
  );
  const scaling: PrintScaling = config.scaling ?? 'fit_to_page';
  const cWidthMm = options?.contentWidthMm ?? options?.physicalWidthMm;
  const cHeightMm = options?.contentHeightMm ?? options?.physicalHeightMm;
  const hasExplicitMm = Boolean(cWidthMm && cWidthMm > 0 && cHeightMm && cHeightMm > 0);
  const hasReliablePhysical = options?.hasReliablePhysicalSize !== false && hasExplicitMm;
  const effOrientation = hasExplicitMm
    ? resolveEffectiveOrientation(config.orientation, cWidthMm!, cHeightMm!)
    : resolveEffectiveOrientation(config.orientation, safeW, safeH);

  const area = getPrintableAreaMm(paperDims.widthMm, paperDims.heightMm, effOrientation, margins);
  const box = computeScaledDrawBoxMm({
    contentWidthMm: hasReliablePhysical ? cWidthMm! : safeW,
    contentHeightMm: hasReliablePhysical ? cHeightMm! : safeH,
    basePaperWidthMm: paperDims.widthMm,
    basePaperHeightMm: paperDims.heightMm,
    orientation: effOrientation,
    scaling: hasReliablePhysical ? scaling : 'fit_to_page',
    portraitMargins: margins,
  });

  return {
    paperWidthMm: box.sheetWidthMm,
    paperHeightMm: box.sheetHeightMm,
    orientation: box.orientation,
    paperAspectRatio: box.sheetWidthMm / box.sheetHeightMm,
    isGrayscale: config.colorMode === 'black_and_white',
    isActualSize: scaling === 'actual_size',
    scaling,
    drawBoxPct: toBoxPct(
      box.offsetXFromPaperMm,
      box.offsetYFromPaperMm,
      box.drawWidthMm,
      box.drawHeightMm,
      box.sheetWidthMm,
      box.sheetHeightMm
    ),
    printableBoxPct: toBoxPct(
      area.margins.leftMm,
      area.margins.topMm,
      area.printableWidthMm,
      area.printableHeightMm,
      box.sheetWidthMm,
      box.sheetHeightMm
    ),
    hasReportedMargins,
    exceedsPrintableBounds: hasReliablePhysical ? box.exceedsPrintableBounds : false,
    scalingReliable: scaling === 'fit_to_page' || hasReliablePhysical,
  };
}

export function resolvePreviewNUpFacePlan(
  pageSizesPt: ReadonlyArray<{ w: number; h: number }>,
  config: DocumentPrintConfig,
  customPaperSizes?: readonly CustomPaperSizeSummary[],
  capabilities?: StudioPublicCapabilities
) {
  const paperDims = resolvePaperPhysicalDimensions(config.paperSize, customPaperSizes);
  const { margins, hasReportedMargins } = resolvePreviewPortraitMargins(
    config.paperSize,
    capabilities
  );
  return planNUpFaceLayout({
    pagesPerSheet: normalizePagesPerSheet(config.pagesPerSheet),
    requestedOrientation: config.orientation,
    pageSizesMm: pageSizesPt.map((pt) => ({
      widthMm: pdfPointsToMm(pt.w),
      heightMm: pdfPointsToMm(pt.h),
    })),
    basePaperWidthMm: paperDims.widthMm,
    basePaperHeightMm: paperDims.heightMm,
    portraitMargins: margins,
    hasReportedMargins,
  });
}

export function resolvePreviewSheetGroups(
  isPdf: boolean,
  config: DocumentPrintConfig,
  totalPages: number
) {
  const pageInfo = isPdf
    ? resolveSelectedPageNumbers(config.pageSelection, totalPages)
    : { pages: [1], isValid: true };
  const pages = pageInfo.pages;
  const pagesPerSheet = isPdf ? normalizePagesPerSheet(config.pagesPerSheet) : 1;
  const sheetGroups = chunkPagesForNUp(pages, pagesPerSheet);
  return { pageInfo, pages, pagesPerSheet, sheetGroups, faceCount: sheetGroups.length };
}
