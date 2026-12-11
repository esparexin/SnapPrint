import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  SmartPaperCrop,
  SmartPaperLayout,
} from '@snapprint/contracts';
import { applyCropToVisualPlacement, isPdfDocument } from '@snapprint/domain';
import type { UploadedDocInfo } from './document-print-workflow-helpers';
import { computeFirstSelectedPdfPage, type SubEditorState } from './smart-paper-ui-helpers';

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
      const g = layout.groups?.find((x) => x.groupId === p.groupId);
      return applyCropToVisualPlacement(
        p,
        g?.paperWidthMm ?? layout.paperWidthMm,
        g?.paperHeightMm ?? layout.paperHeightMm,
        crop,
        rawAspect
      );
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
        isPdf: isPdfDocument(cardDoc.filename, cardDoc.mimeType),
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
          isPdf: isPdfDocument(cropDoc.filename, cropDoc.mimeType),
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
