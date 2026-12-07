'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  SmartPaperCrop,
  SmartPaperLayout,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import { UploadedDocInfo } from './document-print-workflow-helpers';
import {
  deriveInitialAdjustmentSeed,
  getValidationMessage,
  patchPlacementAt,
} from './smart-paper-layout-helpers';
import {
  buildPrintableMarginsMap,
  computeAspectRatioMap,
  hasMismatchedLayoutSources,
  SubEditorState,
  toggleSetItem,
  tryBuildSmartPaperLayout,
  validateAdjustmentLayout,
} from './smart-paper-ui-helpers';
import { buildPdfAspectRequests, usePdfPagePreviews } from './use-pdf-page-previews';

export function useSmartPaperAdjustment(
  docs: UploadedDocInfo[],
  configs: DocumentPrintConfig[],
  pageCounts: Record<string, number>,
  customPaperSizes?: readonly CustomPaperSizeSummary[],
  initialLayout?: SmartPaperLayout,
  capabilities?: StudioPublicCapabilities
) {
  const marginsMap = useMemo(() => buildPrintableMarginsMap(capabilities), [capabilities]);
  const seed = useMemo(() => deriveInitialAdjustmentSeed(configs, initialLayout), []);
  const [combinedIds, setCombinedIds] = useState<Set<string>>(seed.combined);
  const [cardIds, setCardIds] = useState<Set<string>>(seed.cards);
  const [cropsByAsset, setCropsByAsset] = useState<Map<string, SmartPaperCrop>>(seed.crops);
  const [subEditor, setSubEditor] = useState<SubEditorState>(null);
  const [error, setError] = useState<string | null>(null);
  const pdfFirstPages = usePdfPagePreviews(useMemo(() => buildPdfAspectRequests(docs), [docs]));
  const aspectRatios = useMemo(
    () => computeAspectRatioMap(docs, pdfFirstPages.pages),
    [docs, pdfFirstPages.pages]
  );

  const buildOpts = (c: Set<string>, k: Set<string>, r: Map<string, SmartPaperCrop>) => ({
    combinedAssetIds: c,
    standardCardAssetIds: k,
    cropsByAsset: r,
    aspectRatiosByAsset: aspectRatios,
    printableMarginsByPaperSize: marginsMap,
  });
  function regenerate(c: Set<string>, k: Set<string>, r: Map<string, SmartPaperCrop>) {
    const built = tryBuildSmartPaperLayout(
      configs,
      pageCounts,
      customPaperSizes,
      buildOpts(c, k, r)
    );
    if (built.layout) setLayout(built.layout);
    setError(built.error);
  }
  const [layout, setLayout] = useState<SmartPaperLayout | null>(
    () =>
      initialLayout ??
      tryBuildSmartPaperLayout(
        configs,
        pageCounts,
        customPaperSizes,
        buildOpts(seed.combined, seed.cards, seed.crops)
      ).layout
  );
  const baselineJson = useMemo(() => JSON.stringify(initialLayout ?? layout), []);
  const isDirty = JSON.stringify(layout) !== baselineJson;

  useEffect(() => {
    if (hasMismatchedLayoutSources(configs, layout)) regenerate(combinedIds, cardIds, cropsByAsset);
  }, [configs]);

  const toggleCombine = (assetId: string) => {
    const n = toggleSetItem(combinedIds, assetId);
    setCombinedIds(n);
    regenerate(n, cardIds, cropsByAsset);
  };
  const toggleCard = (assetId: string) => {
    const next = toggleSetItem(cardIds, assetId);
    setSubEditor(next.has(assetId) ? { kind: 'card', assetId } : null);
    setCardIds(next);
    regenerate(combinedIds, next, cropsByAsset);
  };
  const setCardCrop = (assetId: string, crop: SmartPaperCrop | undefined) => {
    const next = new Map(cropsByAsset);
    if (crop) next.set(assetId, crop);
    else next.delete(assetId);
    setCropsByAsset(next);
    regenerate(combinedIds, cardIds, next);
  };
  const applyPlacementCrop = (crop: SmartPaperCrop | undefined) => {
    const target = subEditor?.kind === 'crop' ? layout?.placements[subEditor.index] : undefined;
    if (target) setCardCrop(target.assetId, crop);
    setSubEditor(null);
  };
  const updatePlacement = (idx: number, patch: Partial<SmartPaperLayout['placements'][number]>) => {
    setLayout((curr) => patchPlacementAt(curr, idx, patch));
    setError(null);
  };
  const resetLayout = () => {
    setCropsByAsset(new Map());
    setSubEditor(null);
    regenerate(combinedIds, cardIds, new Map());
  };

  const validation = useMemo(
    () => validateAdjustmentLayout(layout, configs, pageCounts, capabilities),
    [layout, configs, pageCounts, capabilities]
  );
  const validationError = getValidationMessage(validation);
  const confirmLayout = () => (!validation || !validation.valid ? null : validation.layout);

  return {
    combinedIds,
    cardIds,
    cropsByAsset,
    subEditor,
    setSubEditor,
    applyPlacementCrop,
    aspectRatios,
    layout,
    error,
    validationError,
    isDirty,
    isValid: Boolean(validation?.valid),
    toggleCombine,
    toggleCard,
    setCardCrop,
    updatePlacement,
    resetLayout,
    confirmLayout,
  };
}
