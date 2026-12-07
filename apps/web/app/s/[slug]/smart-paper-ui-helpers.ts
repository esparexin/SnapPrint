import type { CSSProperties } from 'react';
import type {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  PrintableMarginsMm,
  SmartPaperCrop,
  SmartPaperLayout,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import {
  clampPlacementPosition,
  resolveSmartPaperOutputGroups,
  rotateMarginsClockwiseForLandscape,
  validateSmartPaperLayout,
} from '@snapprint/domain';
import type { UploadedDocInfo } from './document-print-workflow-helpers';
import type { RenderedPdfPage } from './pdf-page-renderer';
import {
  buildPrintableMarginsMap,
  buildSmartPaperLayout,
  type SmartPaperBuildOptions,
} from './smart-paper-layout-builder';
export { buildPrintableMarginsMap };

export type SubEditorState =
  | { kind: 'card'; assetId: string }
  | { kind: 'crop'; index: number }
  | null;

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
  pdfPages?: Record<string, RenderedPdfPage>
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
  return ratios;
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
  const ratio = Math.max(0.1, paperWidthMm / Math.max(1, paperHeightMm));
  return {
    position: 'relative',
    width: '100%',
    maxWidth: `min(100%, calc(46dvh * ${ratio.toFixed(4)}))`,
    margin: '0 auto',
    aspectRatio: `${paperWidthMm} / ${paperHeightMm}`,
    border: '1px solid #94a3b8',
    background: '#ffffff',
    overflow: 'hidden',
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
  options: SmartPaperBuildOptions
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
  pageCounts: Record<string, number>,
  capabilities?: StudioPublicCapabilities
) {
  if (!layout) return null;
  const printableMarginsByGroup = new Map<string, PrintableMarginsMm>();
  for (const g of resolveSmartPaperOutputGroups(layout)) {
    const raw =
      capabilities?.paperSizeCapabilities?.[g.paperSize]?.printableMarginsMm ??
      capabilities?.printableMarginsMm;
    if (raw)
      printableMarginsByGroup.set(
        g.groupId,
        g.paperWidthMm > g.paperHeightMm ? rotateMarginsClockwiseForLandscape(raw) : raw
      );
  }
  return validateSmartPaperLayout(
    layout,
    new Map(configs.map((c) => [c.assetId, pageCounts[c.assetId] ?? 1])),
    { printableMarginsByGroup }
  );
}

export function computeFirstSelectedPdfPage(pageSelection: string, pageCount: number): number {
  const m = pageSelection.match(/\d+/);
  if (!m) return 1;
  const n = Number(m[0]);
  return Number.isFinite(n) && n >= 1 ? Math.min(Math.max(1, pageCount), n) : 1;
}

export function resolveAdjustmentTargets(
  docs: UploadedDocInfo[],
  configs: DocumentPrintConfig[],
  state: {
    layout: SmartPaperLayout | null;
    subEditor: SubEditorState;
    cropsByAsset: Map<string, SmartPaperCrop>;
    aspectRatios: Map<string, number>;
  }
) {
  const { layout, subEditor, cropsByAsset, aspectRatios } = state;
  const cardDoc =
    subEditor?.kind === 'card' ? docs.find((d) => d.assetId === subEditor.assetId) : undefined;
  const cardCfg = cardDoc ? configs.find((c) => c.assetId === cardDoc.assetId) : undefined;
  const card = cardDoc?.previewUrl
    ? {
        assetId: cardDoc.assetId,
        filename: cardDoc.filename,
        previewUrl: cardDoc.previewUrl,
        isPdf: cardDoc.filename.toLowerCase().endsWith('.pdf'),
        pageNumber: computeFirstSelectedPdfPage(cardCfg?.pageSelection ?? '1', cardDoc.pageCount),
        sourceWidth: cardDoc.widthPx ?? 856,
        sourceHeight: cardDoc.heightPx ?? 540,
        crop: cropsByAsset.get(cardDoc.assetId),
      }
    : null;
  const cropPlacement =
    subEditor?.kind === 'crop' ? layout?.placements[subEditor.index] : undefined;
  const cropDoc = cropPlacement ? docs.find((d) => d.assetId === cropPlacement.assetId) : undefined;
  const crop =
    cropPlacement && cropDoc?.previewUrl
      ? {
          filename: cropDoc.filename,
          previewUrl: cropDoc.previewUrl,
          isPdf: cropDoc.filename.toLowerCase().endsWith('.pdf'),
          pageNumber: cropPlacement.pageNumber,
          fallbackAspectRatio: aspectRatios.get(cropDoc.assetId) ?? 210 / 297,
          initialCrop: cropPlacement.crop,
        }
      : null;
  return { card, crop };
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
