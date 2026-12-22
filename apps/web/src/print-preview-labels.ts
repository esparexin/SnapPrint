import type {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  PrintScaling,
} from '@snapprint/contracts';
import {
  calculateNUpPrintedFaceCount,
  isPdfDocument,
  normalizePagesPerSheet,
} from '@snapprint/domain';
import {
  resolveSelectedPageNumbers,
  type BoxPercent,
  type PreviewSheetGeometry,
} from './print-preview-helpers.js';

export function boxPctToStyle(box: BoxPercent): Record<string, string> {
  return {
    position: 'absolute',
    left: `${box.leftPct.toFixed(3)}%`,
    top: `${box.topPct.toFixed(3)}%`,
    width: `${box.widthPct.toFixed(3)}%`,
    height: `${box.heightPct.toFixed(3)}%`,
  };
}

export function formatScalingLabel(scaling: PrintScaling): string {
  if (scaling === 'actual_size') return 'Actual Size';
  if (scaling === 'shrink_to_fit') return 'Shrink to Fit';
  return 'Fit to Page';
}

export function formatPreviewCaption(geometry: PreviewSheetGeometry): string | null {
  if (!geometry.scalingReliable) {
    const modeLabel = geometry.isGrayscale ? 'Black & White' : 'Colour';
    const scalingLabel = formatScalingLabel(geometry.scaling);
    return `Physical size unavailable; preview approximates ${scalingLabel}, paper framing, and ${modeLabel} output.`;
  }
  return null;
}

export function resolvePreviewNotice(
  pageError: string | undefined,
  pageSelection: string,
  totalPages: number,
  geometry: PreviewSheetGeometry,
  isUnconfirmed?: boolean
): string | null {
  if (isUnconfirmed) {
    return 'Confirm which pages to print (e.g. all, 1, 1-5) before placing your order.';
  }
  if (pageError) {
    return `Page range "${pageSelection}" is invalid (${pageError}). Showing all ${totalPages} pages.`;
  }
  if (geometry.exceedsPrintableBounds) {
    return 'Actual Size exceeds printable paper bounds. Consider Shrink to Fit or Fit to Page.';
  }
  if (!geometry.scalingReliable) {
    return 'Exact physical dimensions are unavailable for this file; preview falls back to Fit framing.';
  }
  return null;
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

export function formatPreviewPanelMeta(p: {
  sizeLabel: string;
  config: DocumentPrintConfig;
  isPdf: boolean;
  docPageCount: number;
  perSheet: number;
}): string {
  const colorLabel = p.config.colorMode === 'color' ? 'Colour' : 'Black & White';
  const sidesLabel = p.config.sides === 'double_sided' ? 'Double-sided' : 'Single-sided';
  const copiesLabel = `${p.config.copies} ${p.config.copies === 1 ? 'copy' : 'copies'}`;
  const pageLabel =
    p.config.pageSelection.trim().toLowerCase() === 'all' ? 'All' : p.config.pageSelection;
  const pagesBadge = p.isPdf && p.docPageCount > 1 ? ` · Pages: ${pageLabel}` : '';
  const nupBadge = p.isPdf && p.perSheet > 1 ? ` · ${p.perSheet} per sheet` : '';
  return `${p.sizeLabel} · ${colorLabel} · ${sidesLabel} · ${copiesLabel}${pagesBadge}${nupBadge}`;
}

export function deriveStorefrontPreviewPanelMeta(p: {
  filename: string;
  resolvedMime?: string | null;
  docPageCount: number;
  config: DocumentPrintConfig;
  sizeLabel: string;
  pageMeta: {
    activeIndex: number;
    selectedPages: readonly number[];
    sheetCount?: number;
    pagesPerSheet?: number;
    isPdf: boolean;
  } | null;
  customPaperSizes?: readonly CustomPaperSizeSummary[];
}) {
  const safeCount = Math.max(1, p.docPageCount);
  const pages =
    p.pageMeta?.selectedPages ??
    resolveSelectedPageNumbers(p.config.pageSelection, safeCount).pages;
  const isPdf = p.pageMeta?.isPdf ?? isPdfDocument(p.filename, p.resolvedMime ?? undefined);
  const perSheet =
    p.pageMeta?.pagesPerSheet ?? (isPdf ? normalizePagesPerSheet(p.config.pagesPerSheet) : 1);
  const total = p.pageMeta?.sheetCount ?? calculateNUpPrintedFaceCount(pages.length, perSheet);
  const safeIdx = Math.max(0, Math.min(total - 1, p.pageMeta?.activeIndex ?? 0));
  const metaSummary = formatPreviewPanelMeta({
    sizeLabel: p.sizeLabel,
    config: p.config,
    isPdf,
    docPageCount: p.docPageCount,
    perSheet,
  });
  return { pages, isPdf, perSheet, total, safeIdx, metaSummary };
}

export function resolvePreviewScrollBehavior(): ScrollBehavior {
  if (
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  ) {
    return 'instant' as ScrollBehavior;
  }
  return 'smooth';
}
