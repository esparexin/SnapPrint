import type { PrintScaling } from '@snapprint/contracts';
import type { BoxPercent, PreviewSheetGeometry } from './print-preview-helpers.js';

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

export function formatPreviewCaption(geometry: PreviewSheetGeometry): string {
  const modeLabel = geometry.isGrayscale ? 'Black & White' : 'Colour';
  const scalingLabel = formatScalingLabel(geometry.scaling);
  if (!geometry.scalingReliable) {
    return `Physical size unavailable; preview approximates ${scalingLabel}, paper framing, and ${modeLabel} output.`;
  }
  if (geometry.hasReportedMargins) {
    return `Visual Print Preview approximates ${scalingLabel}, configured printer margins, and ${modeLabel} output.`;
  }
  return `Visual Print Preview approximates ${scalingLabel}, paper framing, and ${modeLabel} output. Actual printer margins may vary slightly.`;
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
