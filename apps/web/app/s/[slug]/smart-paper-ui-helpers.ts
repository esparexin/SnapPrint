import type { CSSProperties } from 'react';
import type {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  SmartPaperCrop,
  SmartPaperLayout,
} from '@snapprint/contracts';
import { clampPlacementPosition } from '@snapprint/domain';
import type { UploadedDocInfo } from './document-print-workflow-helpers';
import { buildSmartPaperLayout } from './smart-paper-layout-builder';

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

export function computeAspectRatioMap(docs: UploadedDocInfo[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const doc of docs) {
    if (doc.widthPx && doc.heightPx) map.set(doc.assetId, doc.widthPx / doc.heightPx);
  }
  return map;
}

export function getPlacementCanvasBoxStyle(
  xMm: number,
  yMm: number,
  widthMm: number,
  heightMm: number,
  paperWidthMm: number,
  paperHeightMm: number,
  selected: boolean
): CSSProperties {
  return {
    position: 'absolute',
    overflow: 'hidden',
    cursor: 'grab',
    background: '#f8fafc',
    left: `${(xMm / paperWidthMm) * 100}%`,
    top: `${(yMm / paperHeightMm) * 100}%`,
    width: `${(widthMm / paperWidthMm) * 100}%`,
    height: `${(heightMm / paperHeightMm) * 100}%`,
    border: selected ? '2px solid #0284c7' : '1px solid #94a3b8',
  };
}

export function getPaperCanvasStyle(paperWidthMm: number, paperHeightMm: number): CSSProperties {
  return {
    position: 'relative',
    width: '100%',
    maxHeight: '40vh',
    margin: '0 auto',
    aspectRatio: `${paperWidthMm} / ${paperHeightMm}`,
    border: '1px solid #94a3b8',
    background: '#ffffff',
    overflow: 'hidden',
    touchAction: 'none',
  };
}

export const CARD_NUDGE_CONTROLS: ReadonlyArray<{ label: string; dx: number; dy: number }> = [
  { label: 'Left', dx: -0.2, dy: 0 },
  { label: 'Right', dx: 0.2, dy: 0 },
  { label: 'Up', dx: 0, dy: -0.2 },
  { label: 'Down', dx: 0, dy: 0.2 },
];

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

export function toggleSetItem(current: Set<string>, item: string): Set<string> {
  const next = new Set(current);
  if (next.has(item)) next.delete(item);
  else next.add(item);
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
