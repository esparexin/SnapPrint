import { CustomPaperSizeSummary, DocumentPrintConfig, PaperSize } from '@snapprint/contracts';
import {
  calculateFitGeometry,
  PAPER_DIMENSIONS,
  parsePageRange,
  PhysicalDimensions,
} from '@snapprint/domain';

export interface SelectedPageNumbersResult {
  pages: number[];
  isValid: boolean;
  error?: string;
}

export interface PreviewSheetGeometry {
  paperWidthMm: number;
  paperHeightMm: number;
  orientation: 'portrait' | 'landscape';
  paperAspectRatio: number;
  isGrayscale: boolean;
  isActualSize: boolean;
}

const MM_PER_CM = 10;
const MM_PER_INCH = 25.4;

export function isPdfAsset(filename: string, mimeType?: string | null): boolean {
  if (mimeType) {
    return mimeType.toLowerCase().includes('pdf');
  }
  return filename.toLowerCase().endsWith('.pdf');
}

export function resolvePaperPhysicalDimensions(
  paperSize: PaperSize,
  customPaperSizes?: readonly CustomPaperSizeSummary[]
): PhysicalDimensions {
  const custom = customPaperSizes?.find((c) => c.id === paperSize);
  if (custom) {
    const factor = custom.unit === 'cm' ? MM_PER_CM : custom.unit === 'in' ? MM_PER_INCH : 1;
    const widthMm = custom.width * factor;
    const heightMm = custom.height * factor;
    return {
      widthMm,
      heightMm,
      widthInches: widthMm / MM_PER_INCH,
      heightInches: heightMm / MM_PER_INCH,
    };
  }
  return PAPER_DIMENSIONS[paperSize] || PAPER_DIMENSIONS.A4;
}

export function resolveSelectedPageNumbers(
  pageSelection: string,
  totalPages: number
): SelectedPageNumbersResult {
  const safeTotal = Math.max(1, totalPages);
  const res = parsePageRange(pageSelection, safeTotal);
  if (res.valid) {
    return { pages: res.pages, isValid: true };
  }
  return {
    pages: Array.from({ length: safeTotal }, (_, i) => i + 1),
    isValid: false,
    error: res.error,
  };
}

export function resolvePreviewSheetGeometry(
  sourceWidthPx: number,
  sourceHeightPx: number,
  config: DocumentPrintConfig,
  customPaperSizes?: readonly CustomPaperSizeSummary[]
): PreviewSheetGeometry {
  const safeW = sourceWidthPx > 0 ? sourceWidthPx : 1;
  const safeH = sourceHeightPx > 0 ? sourceHeightPx : 1;
  const dims = resolvePaperPhysicalDimensions(config.paperSize, customPaperSizes);
  const fit = calculateFitGeometry(safeW, safeH, config.paperSize, config.orientation, dims);
  return {
    paperWidthMm: fit.paperWidthMm,
    paperHeightMm: fit.paperHeightMm,
    orientation: fit.orientation,
    paperAspectRatio: fit.paperWidthMm / fit.paperHeightMm,
    isGrayscale: config.colorMode === 'black_and_white',
    isActualSize: config.scaling === 'actual_size',
  };
}

export function getPreviewSheetFrameStyle(paperWidthMm: number, paperHeightMm: number) {
  const ratio = Math.max(0.1, paperWidthMm / Math.max(1, paperHeightMm));
  return {
    aspectRatio: `${paperWidthMm} / ${paperHeightMm}`,
    maxWidth: `min(100%, calc(var(--sf-preview-sheet-h, 52dvh) * ${ratio.toFixed(4)}))`,
  };
}

export function findClosestVisiblePageIndex(
  scrollTop: number,
  clientHeight: number,
  containerOffsetTop: number,
  elementOffsetTops: ReadonlyArray<number | null>
): number {
  const targetY = scrollTop + clientHeight * 0.35;
  let closestIdx = 0;
  let bestDist = Infinity;
  for (let i = 0; i < elementOffsetTops.length; i++) {
    const offsetTop = elementOffsetTops[i];
    if (offsetTop === null) continue;
    const dist = Math.abs(offsetTop - containerOffsetTop - targetY);
    if (dist < bestDist) {
      bestDist = dist;
      closestIdx = i;
    }
  }
  return closestIdx;
}
