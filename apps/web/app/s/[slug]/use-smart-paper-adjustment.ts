'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  SmartPaperCrop,
  SmartPaperLayout,
} from '@snapprint/contracts';
import { validateSmartPaperLayout } from '@snapprint/domain';
import { UploadedDocInfo } from './document-print-workflow-helpers';
import { deriveInitialAdjustmentSeed } from './smart-paper-layout-builder';
import {
  computeAspectRatioMap,
  hasMismatchedLayoutSources,
  toggleSetItem,
  tryBuildSmartPaperLayout,
} from './smart-paper-ui-helpers';

export function useSmartPaperAdjustment(
  docs: UploadedDocInfo[],
  configs: DocumentPrintConfig[],
  pageCounts: Record<string, number>,
  customPaperSizes?: readonly CustomPaperSizeSummary[],
  initialLayout?: SmartPaperLayout
) {
  const seed = useMemo(() => deriveInitialAdjustmentSeed(configs, initialLayout), []);
  const [combinedIds, setCombinedIds] = useState<Set<string>>(seed.combined);
  const [cardIds, setCardIds] = useState<Set<string>>(seed.cards);
  const [cropsByAsset, setCropsByAsset] = useState<Map<string, SmartPaperCrop>>(seed.crops);
  const [activeCardAssetId, setActiveCardAssetId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const aspectRatios = useMemo(() => computeAspectRatioMap(docs), [docs]);

  const [layout, setLayout] = useState<SmartPaperLayout | null>(
    () =>
      initialLayout ??
      tryBuildSmartPaperLayout(configs, pageCounts, customPaperSizes, {
        combinedAssetIds: seed.combined,
        standardCardAssetIds: seed.cards,
        cropsByAsset: seed.crops,
        aspectRatiosByAsset: aspectRatios,
      }).layout
  );

  const baselineJson = useMemo(() => JSON.stringify(initialLayout ?? layout), []);
  const isDirty = JSON.stringify(layout) !== baselineJson;

  function regenerate(
    nextCombined: Set<string>,
    nextCards: Set<string>,
    nextCrops: Map<string, SmartPaperCrop>
  ) {
    const built = tryBuildSmartPaperLayout(configs, pageCounts, customPaperSizes, {
      combinedAssetIds: nextCombined,
      standardCardAssetIds: nextCards,
      cropsByAsset: nextCrops,
      aspectRatiosByAsset: aspectRatios,
    });
    if (built.layout) setLayout(built.layout);
    setError(built.error);
  }

  useEffect(() => {
    if (hasMismatchedLayoutSources(configs, layout)) regenerate(combinedIds, cardIds, cropsByAsset);
  }, [configs]);

  const toggleCombine = (assetId: string) => {
    const next = toggleSetItem(combinedIds, assetId);
    setCombinedIds(next);
    regenerate(next, cardIds, cropsByAsset);
  };

  const toggleCard = (assetId: string) => {
    const next = toggleSetItem(cardIds, assetId);
    if (next.has(assetId)) setActiveCardAssetId(assetId);
    else if (activeCardAssetId === assetId) setActiveCardAssetId(null);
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

  const updatePlacement = (
    index: number,
    patch: Partial<SmartPaperLayout['placements'][number]>
  ) => {
    setLayout((curr) =>
      curr
        ? {
            ...curr,
            placements: curr.placements.map((p, i) => (i === index ? { ...p, ...patch } : p)),
          }
        : curr
    );
    setError(null);
  };

  const resetLayout = () => regenerate(combinedIds, cardIds, cropsByAsset);

  const validation = useMemo(
    () =>
      layout
        ? validateSmartPaperLayout(
            layout,
            new Map(configs.map((c) => [c.assetId, pageCounts[c.assetId] ?? 1]))
          )
        : null,
    [layout, configs, pageCounts]
  );

  const confirmLayout = (): SmartPaperLayout | null => {
    if (!validation) return null;
    if (!validation.valid) {
      setError(validation.errors[0]?.message ?? 'Invalid layout.');
      return null;
    }
    return validation.layout;
  };

  return {
    combinedIds,
    cardIds,
    cropsByAsset,
    activeCardAssetId,
    setActiveCardAssetId,
    layout,
    error,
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
