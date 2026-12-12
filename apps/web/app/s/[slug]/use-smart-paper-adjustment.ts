'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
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
  patchAssetCropInLayout,
  patchPlacementItem,
} from './smart-paper-layout-mutations';
import { resolveFacePrintSpec, resolveTargetFaceIndex } from './smart-paper-sheet-labels';
import {
  computeAspectRatioMap,
  formatAdjustmentValidationError,
  mergeAspectRatioEntry,
  resolveCropSubEditor,
  SubEditorState,
  tryBuildSmartPaperLayout,
} from './smart-paper-ui-helpers';
import { buildPdfAspectRequests, usePdfPagePreviews } from './use-pdf-page-previews';
import { useSmartPaperLayoutSync } from './use-smart-paper-layout-sync';
import { useSmartPaperOrientation } from './use-smart-paper-orientation';
export function useSmartPaperAdjustment(
  docs: UploadedDocInfo[],
  configs: DocumentPrintConfig[],
  pageCounts: Record<string, number>,
  customPaperSizes?: readonly CustomPaperSizeSummary[],
  initialLayout?: SmartPaperLayout,
  initialAssetId?: string
) {
  const seed = useMemo(() => deriveInitialAdjustmentSeed(configs, initialLayout, pageCounts), []);
  const [combinedIds] = useState<Set<string>>(seed.combined);
  const [cardIds] = useState<Set<string>>(seed.cards);
  const [cropsByAsset, setCropsByAsset] = useState<Map<string, SmartPaperCrop>>(seed.crops);
  const [subEditor, setSubEditor] = useState<SubEditorState>(null);
  const [error, setError] = useState<string | null>(null);
  const startIndex = initialLayout?.placements.findIndex((p) => p.assetId === initialAssetId) ?? -1;
  const [faceIdx, setFaceIdx] = useState(() => {
    const place = initialLayout?.placements[startIndex];
    return place
      ? resolveTargetFaceIndex(initialLayout!, { ...place, groupId: place.groupId ?? 'default' })
      : 0;
  });
  const [selectedIdx, setSelectedIdx] = useState(Math.max(0, startIndex));
  const [inCanvasAddDismissed, setInCanvasAddDismissed] = useState(false);
  const [removedIds, setRemovedIds] = useState<Set<string>>(() => new Set());
  const [naturalAspects, setNaturalAspects] = useState<Map<string, number>>(() => new Map());
  const pdfFirstPages = usePdfPagePreviews(useMemo(() => buildPdfAspectRequests(docs), [docs]));
  const aspectRatios = useMemo(
    () => computeAspectRatioMap(docs, pdfFirstPages.pages, naturalAspects),
    [docs, pdfFirstPages.pages, naturalAspects]
  );
  const reportNaturalAspect = useCallback(
    (assetId: string, ratio: number) =>
      setNaturalAspects((prev) => mergeAspectRatioEntry(prev, assetId, ratio)),
    []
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
    ...{ docs, initialLayout, layout, baselineJson },
    ...{ manualEditRef, pageCounts, customPaperSizes, combinedIds, cardIds, cropsByAsset },
    ...{ aspectRatios, faceIdx, setLayout, setBaselineJson, setError, setFaceIdx, setSelectedIdx },
    configs: effConfigs,
  });
  const setCardCrop = (
    assetId: string,
    crop: SmartPaperCrop | undefined,
    resolvedAspect?: number
  ) => {
    manualEditRef.current = true;
    const next = new Map(cropsByAsset);
    if (crop) next.set(assetId, crop);
    else next.delete(assetId);
    setCropsByAsset(next);
    if (resolvedAspect && resolvedAspect > 0) reportNaturalAspect(assetId, resolvedAspect);
    const ratio = resolvedAspect && resolvedAspect > 0 ? resolvedAspect : aspectRatios.get(assetId);
    setLayout((c) => (c ? patchAssetCropInLayout(c, assetId, crop, ratio) : c));
  };
  const { visible, activeGroup } = sync.view ?? {};
  const selection = visible?.find(({ index }) => index === selectedIdx) ?? visible?.[0];
  const paperOrientation = useSmartPaperOrientation(layout, activeGroup, {
    ...{ configs, manualEditRef, setLayout, setError, pageCounts, customPaperSizes },
  });
  return {
    ...{ subEditor, setSubEditor, aspectRatios, reportNaturalAspect, layout },
    ...paperOrientation,
    view: sync.view,
    faceIdx: sync.safeFaceIdx,
    activeFace: sync.activeFace,
    setFaceIdx,
    ...{ selection, setSelectedIdx, error, inCanvasAddDismissed, setCardCrop },
    startCrop: () => setSubEditor(resolveCropSubEditor(selection)),
    unplacedIds: sync.unplacedIds,
    incompatibleIds: sync.incompatibleIds,
    setPendingAdd: sync.setPendingAdd,
    dismissInCanvasAdd: () => setInCanvasAddDismissed(true),
    getActiveFaceSpec: (face: { groupId: string } | undefined = sync.activeFace) =>
      resolveFacePrintSpec(layout, face, resolveSmartPaperOutputGroups),
    validationError:
      sync.unplacedIds.length > 0 ? null : formatAdjustmentValidationError(sync.validation),
    isDirty: JSON.stringify(layout) !== baselineJson || sync.unplacedIds.length > 0,
    isValid: sync.unplacedIds.length === 0 && Boolean(sync.validation?.valid),
    retryUnplaced: (m: 'same_page' | 'different_page') => sync.applyAddedIds(sync.unplacedIds, m),
    applyPlacementCrop: (crop: SmartPaperCrop | undefined, resolvedAspect?: number) => {
      const t = subEditor?.kind === 'crop' ? layout?.placements[subEditor.index] : undefined;
      if (t) setCardCrop(t.assetId, crop, resolvedAspect);
      setSubEditor(null);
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
