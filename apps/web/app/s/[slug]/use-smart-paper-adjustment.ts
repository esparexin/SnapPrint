'use client';

import { useMemo, useRef, useState } from 'react';
import type {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  SmartPaperCrop,
  SmartPaperLayout,
} from '@snapprint/contracts';
import { removePlacementFromLayout, resolveSmartPaperOutputGroups } from '@snapprint/domain';
import { UploadedDocInfo } from './document-print-workflow-helpers';
import { deriveInitialAdjustmentSeed } from './smart-paper-layout-builder';
import {
  applyPlacementRemovalStep,
  deriveEffectiveConfigsFromLayout,
  patchAssetCardInLayout,
  patchAssetCropInLayout,
  patchPlacementItem,
} from './smart-paper-layout-mutations';
import { resolveFacePrintSpec } from './smart-paper-sheet-labels';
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
  initialAddMode?: 'same_page' | 'different_page' | null,
  initialTargetFace?: { groupId: string; sheetNumber: number; side: 'front' | 'back' }
) {
  const seed = useMemo(() => deriveInitialAdjustmentSeed(configs, initialLayout), []);
  const [combinedIds] = useState<Set<string>>(seed.combined);
  const [cardIds, setCardIds] = useState<Set<string>>(seed.cards);
  const [cropsByAsset, setCropsByAsset] = useState<Map<string, SmartPaperCrop>>(seed.crops);
  const [subEditor, setSubEditor] = useState<SubEditorState>(null);
  const [error, setError] = useState<string | null>(null);
  const [faceIdx, setFaceIdx] = useState(0);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [inCanvasAddDismissed, setInCanvasAddDismissed] = useState(false);
  const [removedIds, setRemovedIds] = useState<Set<string>>(() => new Set());
  const pdfFirstPages = usePdfPagePreviews(useMemo(() => buildPdfAspectRequests(docs), [docs]));
  const aspectRatios = useMemo(
    () => computeAspectRatioMap(docs, pdfFirstPages.pages),
    [docs, pdfFirstPages.pages]
  );
  const [layout, setLayout] = useState<SmartPaperLayout | null>(() => {
    if (initialLayout) return initialLayout;
    return tryBuildSmartPaperLayout(configs, pageCounts, customPaperSizes, {
      combinedAssetIds: combinedIds,
      standardCardAssetIds: cardIds,
      cropsByAsset,
      aspectRatiosByAsset: aspectRatios,
    }).layout;
  });
  const [baselineJson, setBaselineJson] = useState(() => JSON.stringify(initialLayout ?? layout));
  const manualEditRef = useRef(false);
  const effConfigs = useMemo(
    () => deriveEffectiveConfigsFromLayout(configs, layout, removedIds),
    [configs, layout, removedIds]
  );
  const sync = useSmartPaperLayoutSync({
    ...{ docs, initialLayout, initialAddMode, initialTargetFace, layout, baselineJson },
    ...{ manualEditRef, pageCounts, customPaperSizes, combinedIds, cardIds, cropsByAsset },
    ...{ aspectRatios, faceIdx, setLayout, setBaselineJson, setError, setFaceIdx, setSelectedIdx },
    configs: effConfigs,
  });

  const setCardCrop = (assetId: string, crop: SmartPaperCrop | undefined) => {
    const next = new Map(cropsByAsset);
    if (crop) next.set(assetId, crop);
    else next.delete(assetId);
    setCropsByAsset(next);
    setLayout((c) => (c ? patchAssetCropInLayout(c, assetId, crop, aspectRatios.get(assetId)) : c));
  };

  return {
    subEditor,
    setSubEditor,
    aspectRatios,
    layout,
    faces: sync.faces,
    faceIdx: sync.safeFaceIdx,
    activeFace: sync.activeFace,
    setFaceIdx,
    selectedIdx,
    setSelectedIdx,
    unplacedIds: sync.unplacedIds,
    incompatibleIds: sync.incompatibleIds,
    setPendingAdd: sync.setPendingAdd,
    error,
    inCanvasAddDismissed,
    dismissInCanvasAdd: () => setInCanvasAddDismissed(true),
    setCardCrop,
    getActiveFaceSpec: (face: { groupId: string } | undefined = sync.activeFace) =>
      resolveFacePrintSpec(layout, face, resolveSmartPaperOutputGroups),
    validationError:
      sync.unplacedIds.length > 0 ? null : formatAdjustmentValidationError(sync.validation),
    isDirty: JSON.stringify(layout) !== baselineJson || sync.unplacedIds.length > 0,
    isValid: sync.unplacedIds.length === 0 && Boolean(sync.validation?.valid),
    retryUnplaced: (m: 'same_page' | 'different_page') => sync.applyAddedIds(sync.unplacedIds, m),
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
      const ar = aspectRatios.get(assetId);
      const crop = cropsByAsset.get(assetId);
      setLayout((c) => (c ? patchAssetCardInLayout(c, assetId, on, ar, crop) : c));
    },
    updatePlacement: (i: number, patch: Partial<SmartPaperLayout['placements'][number]>) => {
      manualEditRef.current = true;
      setLayout((c) => patchPlacementItem(c, i, patch));
      setError(null);
    },
    removePlacement: (index: number) => {
      manualEditRef.current = true;
      if (!layout) return;
      const res = applyPlacementRemovalStep(layout, index, removePlacementFromLayout);
      if (!res.next) return setError('At least one photo or page is required in the layout.');
      if (res.removedAssetId) setRemovedIds((prev) => new Set(prev).add(res.removedAssetId!));
      setLayout(res.next);
      setSubEditor(null);
      setError(null);
    },
    confirmLayout: (): SmartPaperLayout | null =>
      sync.unplacedIds.length === 0 && sync.validation?.valid ? sync.validation.layout : null,
  };
}
