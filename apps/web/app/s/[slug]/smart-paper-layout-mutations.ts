import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  SmartPaperCrop,
  SmartPaperLayout,
} from '@snapprint/contracts';
import { clampPlacementPosition } from '@snapprint/domain';
import type { UploadedDocInfo } from './document-print-workflow-helpers';
import { computeFirstSelectedPdfPage, type SubEditorState } from './smart-paper-ui-helpers';

export function patchAssetCardInLayout(
  layout: SmartPaperLayout,
  assetId: string,
  enableCard: boolean,
  aspectRatio: number | undefined,
  crop: SmartPaperCrop | undefined
): SmartPaperLayout {
  return {
    ...layout,
    placements: layout.placements.map((p) => {
      if (p.assetId !== assetId) return p;
      const g = layout.groups?.find((x) => x.groupId === p.groupId);
      const pW = g?.paperWidthMm ?? layout.paperWidthMm;
      const pH = g?.paperHeightMm ?? layout.paperHeightMm;
      const ratio = aspectRatio && aspectRatio > 0 ? aspectRatio : pW / pH;
      const nextW = enableCard ? 85.6 : Math.min(p.widthMm, pW);
      const nextH = enableCard ? 53.98 : Number(Math.min(pH, nextW / ratio).toFixed(2));
      const next = {
        ...p,
        frameMode: (enableCard ? 'standard_card' : 'visual') as 'standard_card' | 'visual',
        widthMm: nextW,
        heightMm: nextH,
        crop,
      };
      return { ...next, ...clampPlacementPosition(next, pW, pH, next.xMm, next.yMm) };
    }),
  };
}

export function patchAssetCropInLayout(
  layout: SmartPaperLayout,
  assetId: string,
  crop: SmartPaperCrop | undefined,
  rawAspect: number | undefined
): SmartPaperLayout {
  return {
    ...layout,
    placements: layout.placements.map((p) => {
      if (p.assetId !== assetId) return p;
      if (p.frameMode === 'standard_card') return { ...p, crop };
      const g = layout.groups?.find((x) => x.groupId === p.groupId);
      const pW = g?.paperWidthMm ?? layout.paperWidthMm;
      const pH = g?.paperHeightMm ?? layout.paperHeightMm;
      const quarterTurn = p.rotationDegrees === 90 || p.rotationDegrees === 270;
      const maxUnrotatedW = quarterTurn ? pH : pW;
      const maxUnrotatedH = quarterTurn ? pW : pH;
      const baseAspect = rawAspect && rawAspect > 0 ? rawAspect : pW / pH;
      const cropAspect = crop
        ? baseAspect * (crop.widthRatio / Math.max(0.05, crop.heightRatio))
        : baseAspect;
      const targetArea = Math.max(100, p.widthMm * p.heightMm);
      let nextW = Math.sqrt(targetArea * cropAspect);
      let nextH = nextW / cropAspect;
      if (nextW > maxUnrotatedW) {
        nextW = maxUnrotatedW;
        nextH = nextW / cropAspect;
      }
      if (nextH > maxUnrotatedH) {
        nextH = maxUnrotatedH;
        nextW = nextH * cropAspect;
      }
      const next = {
        ...p,
        crop,
        widthMm: Number(Math.max(15, nextW).toFixed(2)),
        heightMm: Number(Math.max(15, nextH).toFixed(2)),
      };
      return { ...next, ...clampPlacementPosition(next, pW, pH, next.xMm, next.yMm) };
    }),
  };
}

export const DEFAULT_VISUAL_CROP: SmartPaperCrop = {
  xRatio: 0,
  yRatio: 0,
  widthRatio: 1,
  heightRatio: 1,
};

export const VISUAL_CROP_HANDLES = [
  {
    id: 'nw' as const,
    label: 'Top-left crop handle',
    left: '0%',
    top: '0%',
    cursor: 'nwse-resize',
  },
  {
    id: 'ne' as const,
    label: 'Top-right crop handle',
    left: '100%',
    top: '0%',
    cursor: 'nesw-resize',
  },
  {
    id: 'sw' as const,
    label: 'Bottom-left crop handle',
    left: '0%',
    top: '100%',
    cursor: 'nesw-resize',
  },
  {
    id: 'se' as const,
    label: 'Bottom-right crop handle',
    left: '100%',
    top: '100%',
    cursor: 'nwse-resize',
  },
] as const;

export interface SmartPaperSyncInput {
  docs: UploadedDocInfo[];
  initialLayout?: SmartPaperLayout;
  initialAddMode?: 'same_page' | 'different_page' | null;
  initialTargetFace?: { groupId: string; sheetNumber: number; side: 'front' | 'back' };
  layout: SmartPaperLayout | null;
  baselineJson: string;
  manualEditRef: { current: boolean };
  configs: DocumentPrintConfig[];
  pageCounts: Record<string, number>;
  customPaperSizes?: readonly CustomPaperSizeSummary[];
  combinedIds: Set<string>;
  cardIds: Set<string>;
  cropsByAsset: Map<string, SmartPaperCrop>;
  aspectRatios: Map<string, number>;
  faceIdx: number;
  setLayout: (l: SmartPaperLayout | null) => void;
  setBaselineJson: (s: string) => void;
  setError: (e: string | null) => void;
  setFaceIdx: (idx: number) => void;
  setSelectedIdx?: (idx: number) => void;
}

export function patchPlacementItem(
  layout: SmartPaperLayout | null,
  index: number,
  patch: Partial<SmartPaperLayout['placements'][number]>
): SmartPaperLayout | null {
  return layout
    ? {
        ...layout,
        placements: layout.placements.map((p, i) => (i === index ? { ...p, ...patch } : p)),
      }
    : null;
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

export function deriveEffectiveConfigsFromLayout(
  configs: DocumentPrintConfig[],
  layout: SmartPaperLayout | null,
  removedIds?: ReadonlySet<string>
): DocumentPrintConfig[] {
  if (!layout) return configs;
  const srcMap = new Map(layout.sources.map((s) => [s.assetId, s]));
  return configs.flatMap((c) => {
    const s = srcMap.get(c.assetId);
    if (s) return [{ ...c, copies: s.copies, pageSelection: s.pageSelection }];
    return removedIds?.has(c.assetId) ? [] : [c];
  });
}

export function applyPlacementRemovalStep(
  layout: SmartPaperLayout,
  index: number,
  removeFn: (l: SmartPaperLayout, i: number) => SmartPaperLayout | null
): { next: SmartPaperLayout | null; removedAssetId?: string } {
  const next = removeFn(layout, index);
  if (!next) return { next: null };
  const removedAssetId = layout.placements[index]?.assetId;
  return {
    next,
    removedAssetId:
      removedAssetId && !next.sources.some((s) => s.assetId === removedAssetId)
        ? removedAssetId
        : undefined,
  };
}
