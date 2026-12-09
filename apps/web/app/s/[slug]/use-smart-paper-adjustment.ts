'use client';

import { useMemo, useRef, useState } from 'react';
import type {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  SmartPaperCrop,
  SmartPaperLayout,
} from '@snapprint/contracts';
import { UploadedDocInfo } from './document-print-workflow-helpers';
import { deriveInitialAdjustmentSeed } from './smart-paper-layout-builder';
import {
  patchAssetCardInLayout,
  patchAssetCropInLayout,
  patchPlacementItem,
} from './smart-paper-layout-mutations';
import {
  computeAspectRatioMap,
  formatAdjustmentValidationError,
  SubEditorState,
  toggleSetItem,
  tryBuildSmartPaperLayout,
} from './smart-paper-ui-helpers';
import { buildPdfAspectRequests, usePdfPagePreviews } from './use-pdf-page-previews';
import { useSmartPaperLayoutSync } from './use-smart-paper-layout-sync';

export function useSmartPaperAdjustment(
  docs: UploadedDocInfo[],
  configs: DocumentPrintConfig[],
  pageCounts: Record<string, number>,
  customPaperSizes?: readonly CustomPaperSizeSummary[],
  initialLayout?: SmartPaperLayout,
  initialAddMode?: 'same_page' | 'different_page' | null
) {
  const seed = useMemo(() => deriveInitialAdjustmentSeed(configs, initialLayout), []);
  const [combinedIds] = useState<Set<string>>(seed.combined);
  const [cardIds, setCardIds] = useState<Set<string>>(seed.cards);
  const [cropsByAsset, setCropsByAsset] = useState<Map<string, SmartPaperCrop>>(seed.crops);
  const [subEditor, setSubEditor] = useState<SubEditorState>(null);
  const [error, setError] = useState<string | null>(null);
  const [faceIdx, setFaceIdx] = useState(0);
  const pdfFirstPages = usePdfPagePreviews(useMemo(() => buildPdfAspectRequests(docs), [docs]));
  const aspectRatios = useMemo(
    () => computeAspectRatioMap(docs, pdfFirstPages.pages),
    [docs, pdfFirstPages.pages]
  );
  const [layout, setLayout] = useState<SmartPaperLayout | null>(
    () =>
      initialLayout ??
      tryBuildSmartPaperLayout(configs, pageCounts, customPaperSizes, {
        combinedAssetIds: combinedIds,
        standardCardAssetIds: cardIds,
        cropsByAsset,
        aspectRatiosByAsset: aspectRatios,
      }).layout
  );
  const [baselineJson, setBaselineJson] = useState(() => JSON.stringify(initialLayout ?? layout));
  const manualEditRef = useRef(false);
  const sync = useSmartPaperLayoutSync({
    docs,
    initialLayout,
    initialAddMode,
    layout,
    baselineJson,
    manualEditRef,
    configs,
    pageCounts,
    customPaperSizes,
    combinedIds,
    cardIds,
    cropsByAsset,
    aspectRatios,
    faceIdx,
    setLayout,
    setBaselineJson,
    setError,
    setFaceIdx,
  });

  const setCardCrop = (assetId: string, crop: SmartPaperCrop | undefined) => {
    const next = new Map(cropsByAsset);
    if (crop) next.set(assetId, crop);
    else next.delete(assetId);
    setCropsByAsset(next);
    setLayout((curr) =>
      curr ? patchAssetCropInLayout(curr, assetId, crop, aspectRatios.get(assetId)) : curr
    );
  };

  return {
    subEditor,
    setSubEditor,
    aspectRatios,
    layout,
    faces: sync.faces,
    faceIdx: sync.safeFaceIdx,
    setFaceIdx,
    unplacedIds: sync.unplacedIds,
    incompatibleIds: sync.incompatibleIds,
    setPendingMode: sync.setPendingMode,
    error,
    validationError:
      sync.unplacedIds.length > 0 ? null : formatAdjustmentValidationError(sync.validation),
    isDirty: JSON.stringify(layout) !== baselineJson || sync.unplacedIds.length > 0,
    isValid: sync.unplacedIds.length === 0 && Boolean(sync.validation?.valid),
    retryUnplaced: (mode: 'same_page' | 'different_page') =>
      sync.applyAddedIds(sync.unplacedIds, mode),
    setCardCrop,
    applyPlacementCrop: (crop: SmartPaperCrop | undefined) => {
      const t = subEditor?.kind === 'crop' ? layout?.placements[subEditor.index] : undefined;
      if (t) setCardCrop(t.assetId, crop);
      setSubEditor(null);
    },
    toggleCard: (assetId: string) => {
      const next = toggleSetItem(cardIds, assetId);
      const on = next.has(assetId);
      setCardIds(next);
      setSubEditor(on ? { kind: 'card', assetId } : null);
      setLayout((curr) =>
        curr
          ? patchAssetCardInLayout(
              curr,
              assetId,
              on,
              aspectRatios.get(assetId),
              cropsByAsset.get(assetId)
            )
          : curr
      );
    },
    updatePlacement: (index: number, patch: Partial<SmartPaperLayout['placements'][number]>) => {
      manualEditRef.current = true;
      setLayout((curr) => patchPlacementItem(curr, index, patch));
      setError(null);
    },
    resetLayout: () => {
      setCropsByAsset(new Map());
      setSubEditor(null);
      sync.resetFromClean();
    },
    confirmLayout: (): SmartPaperLayout | null =>
      sync.unplacedIds.length === 0 && sync.validation?.valid ? sync.validation.layout : null,
  };
}
