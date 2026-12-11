import type { CSSProperties } from 'react';
import type {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  SmartPaperCrop,
  SmartPaperLayout,
} from '@snapprint/contracts';
import { clampPlacementPosition, validateSmartPaperLayout } from '@snapprint/domain';
import type { UploadedDocInfo } from './document-print-workflow-helpers';
import type { RenderedPdfPage } from './pdf-page-renderer';
import { buildSmartPaperLayout } from './smart-paper-layout-builder';

export type SubEditorState =
  | { kind: 'card'; assetId: string }
  | { kind: 'crop'; index: number }
  | null;

export function computeAspectRatioSignature(ratios: ReadonlyMap<string, number>): string {
  return Array.from(ratios.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, ratio]) => `${id}:${ratio.toFixed(4)}`)
    .join('|');
}

export function hasMismatchedLayoutSources(
  configs: DocumentPrintConfig[],
  layout: SmartPaperLayout | null
): boolean {
  if (!layout) return false;
  const validIds = new Set(configs.map((c) => c.assetId));
  return (
    configs.some((c) => !layout.sources.some((s) => s.assetId === c.assetId)) ||
    layout.sources.some((s) => !validIds.has(s.assetId))
  );
}

export function computeAspectRatioMap(
  docs: UploadedDocInfo[],
  pdfPages?: Record<string, RenderedPdfPage>,
  naturalAspects?: ReadonlyMap<string, number>
): Map<string, number> {
  const ratios = new Map<string, number>();
  for (const doc of docs) {
    if (doc.widthPx && doc.heightPx && doc.heightPx > 0)
      ratios.set(doc.assetId, doc.widthPx / doc.heightPx);
  }
  if (pdfPages) {
    for (const [id, page] of Object.entries(pdfPages)) {
      if (page.widthPx && page.heightPx && !ratios.has(id))
        ratios.set(id, page.widthPx / page.heightPx);
    }
  }
  naturalAspects?.forEach((ratio, id) => ratios.set(id, ratio));
  return ratios;
}

export function getPlacementCanvasBoxStyle(
  xMm: number,
  yMm: number,
  widthMm: number,
  heightMm: number,
  paperWidthMm: number,
  paperHeightMm: number,
  selected: boolean,
  transientRotateDeg?: number,
  isOverlapping?: boolean
): CSSProperties {
  return {
    position: 'absolute',
    overflow: 'visible',
    cursor: 'grab',
    background: '#f8fafc',
    borderRadius: '3px',
    left: `${(xMm / paperWidthMm) * 100}%`,
    top: `${(yMm / paperHeightMm) * 100}%`,
    width: `${(widthMm / paperWidthMm) * 100}%`,
    height: `${(heightMm / paperHeightMm) * 100}%`,
    border: isOverlapping
      ? '2px solid #dc2626'
      : selected
        ? '2px solid #0284c7'
        : '1px solid #cbd5e1',
    boxShadow: selected ? '0 0 0 2px rgba(2, 132, 199, 0.18)' : 'none',
    transform: transientRotateDeg ? `rotate(${transientRotateDeg}deg)` : undefined,
    transformOrigin: 'center center',
    zIndex: selected ? 10 : 1,
    touchAction: 'none',
  };
}

export function getPaperCanvasStyle(paperWidthMm: number, paperHeightMm: number): CSSProperties {
  const ratio = Math.max(0.1, paperWidthMm / Math.max(1, paperHeightMm));
  return {
    position: 'relative',
    width: '100%',
    maxWidth: `min(100%, calc(var(--sf-paper-max-h, 48dvh) * ${ratio.toFixed(4)}))`,
    margin: '0 auto',
    aspectRatio: `${paperWidthMm} / ${paperHeightMm}`,
    border: '1px solid #cbd5e1',
    borderRadius: '4px',
    background: '#ffffff',
    overflow: 'visible',
    touchAction: 'none',
  };
}

export function getCropPreviewBoxStyle(crop?: SmartPaperCrop): CSSProperties {
  if (!crop) return { position: 'absolute', width: '100%', height: '100%', left: 0, top: 0 };
  return {
    position: 'absolute',
    width: `${100 / crop.widthRatio}%`,
    height: `${100 / crop.heightRatio}%`,
    left: `${-(crop.xRatio / crop.widthRatio) * 100}%`,
    top: `${-(crop.yRatio / crop.heightRatio) * 100}%`,
  };
}

export function mergeAspectRatioEntry(
  prev: Map<string, number>,
  assetId: string,
  ratio: number
): Map<string, number> {
  if (!Number.isFinite(ratio) || ratio <= 0) return prev;
  const cur = prev.get(assetId);
  if (cur !== undefined && Math.abs(cur - ratio) <= 0.005) return prev;
  const next = new Map(prev);
  next.set(assetId, ratio);
  return next;
}

export function tryBuildSmartPaperLayout(
  configs: DocumentPrintConfig[],
  pageCounts: Record<string, number>,
  customPaperSizes: readonly CustomPaperSizeSummary[] | undefined,
  options: {
    combinedAssetIds: ReadonlySet<string>;
    standardCardAssetIds: ReadonlySet<string>;
    cropsByAsset: ReadonlyMap<string, SmartPaperCrop>;
    aspectRatiosByAsset: ReadonlyMap<string, number>;
  }
): { layout: SmartPaperLayout | null; error: string | null } {
  try {
    return {
      layout: buildSmartPaperLayout(configs, pageCounts, customPaperSizes, options),
      error: null,
    };
  } catch (cause) {
    return {
      layout: null,
      error: cause instanceof Error ? cause.message : 'Unable to arrange this layout.',
    };
  }
}

export function computeDraggedPlacementMm(
  placement: SmartPaperLayout['placements'][number],
  paperWidthMm: number,
  paperHeightMm: number,
  drag: { startX: number; startY: number; origX: number; origY: number },
  clientX: number,
  clientY: number,
  rectWidth: number,
  rectHeight: number
) {
  const dxMm = ((clientX - drag.startX) / Math.max(1, rectWidth)) * paperWidthMm;
  const dyMm = ((clientY - drag.startY) / Math.max(1, rectHeight)) * paperHeightMm;
  return clampPlacementPosition(
    placement,
    paperWidthMm,
    paperHeightMm,
    drag.origX + dxMm,
    drag.origY + dyMm
  );
}

export function validateAdjustmentLayout(
  layout: SmartPaperLayout | null,
  configs: DocumentPrintConfig[],
  pageCounts: Record<string, number>
) {
  if (!layout) return null;
  return validateSmartPaperLayout(
    layout,
    new Map(configs.map((c) => [c.assetId, pageCounts[c.assetId] ?? 1]))
  );
}

export function formatAdjustmentValidationError(
  validation: ReturnType<typeof validateAdjustmentLayout>
): string | null {
  if (!validation || validation.valid) return null;
  return (
    validation.errors[0]?.message ??
    'Adjust placements so they stay within sheet boundaries without overlapping.'
  );
}

export function safeCapturePointer(el: Element, pointerId: number, capture: boolean): void {
  try {
    const htmlEl = el as HTMLElement;
    if (capture) htmlEl.setPointerCapture?.(pointerId);
    else htmlEl.releasePointerCapture?.(pointerId);
  } catch {
    // Pointer capture unavailable in some environments
  }
}

export function computeFirstSelectedPdfPage(pageSelection: string, pageCount: number): number {
  const m = pageSelection.match(/\d+/);
  if (!m) return 1;
  const n = Number(m[0]);
  return Number.isFinite(n) && n >= 1 ? Math.min(Math.max(1, pageCount), n) : 1;
}

export function resolveVisiblePlacements<
  G extends { groupId: string },
  F extends { groupId: string; sheetNumber: number; side: string },
>(groups: G[], faces: F[], faceIdx: number, placements: SmartPaperLayout['placements']) {
  const activeFace = faces[faceIdx] ?? faces[0];
  const activeGroup = groups.find((g) => g.groupId === activeFace?.groupId) ?? groups[0];
  const visible =
    activeFace && activeGroup
      ? placements
          .map((p, index) => ({ p, index }))
          .filter(
            ({ p }) =>
              (p.groupId ?? 'default') === activeGroup.groupId &&
              p.sheetNumber === activeFace.sheetNumber &&
              p.side === activeFace.side
          )
      : [];
  return { activeFace, activeGroup, visible };
}

export function resolveCropSubEditor(selection?: {
  p: SmartPaperLayout['placements'][number];
  index: number;
}): SubEditorState {
  if (!selection) return null;
  return selection.p.frameMode === 'standard_card'
    ? { kind: 'card', assetId: selection.p.assetId }
    : { kind: 'crop', index: selection.index };
}
