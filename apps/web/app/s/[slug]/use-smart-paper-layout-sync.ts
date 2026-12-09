'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { planAddDocumentsToLayout, resolveSmartPaperOutputGroups } from '@snapprint/domain';
import type { SmartPaperSyncInput } from './smart-paper-layout-mutations';
import { listLayoutSheetFaces, resolveTargetFaceIndex } from './smart-paper-sheet-labels';
import {
  computeAspectRatioSignature,
  tryBuildSmartPaperLayout,
  validateAdjustmentLayout,
} from './smart-paper-ui-helpers';

export function useSmartPaperLayoutSync(input: SmartPaperSyncInput) {
  const {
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
  } = input;
  const faces = useMemo(
    () =>
      layout
        ? listLayoutSheetFaces(resolveSmartPaperOutputGroups(layout), docs, customPaperSizes)
        : [],
    [layout, docs, customPaperSizes]
  );
  const safeFaceIdx = Math.min(faceIdx, Math.max(0, faces.length - 1));
  const activeFace = faces[safeFaceIdx];
  const validation = useMemo(
    () => validateAdjustmentLayout(layout, configs, pageCounts),
    [layout, configs, pageCounts]
  );
  const [unplacedIds, setUnplacedIds] = useState<string[]>([]);
  const [incompatibleIds, setIncompatibleIds] = useState<string[]>([]);
  const [pendingMode, setPendingMode] = useState<'same_page' | 'different_page' | null>(
    initialAddMode ?? null
  );
  const aspectSig = computeAspectRatioSignature(aspectRatios);
  const prevAspectRef = useRef(aspectSig);

  const applyAddedIds = (ids: readonly string[], mode: 'same_page' | 'different_page') => {
    if (!layout || ids.length === 0) return;
    const plan = planAddDocumentsToLayout({
      baseLayout: layout,
      configs,
      pageCounts,
      customPaperSizes,
      aspectRatios,
      cardIds,
      cropsByAsset,
      newAssetIds: ids,
      mode,
      targetFace: activeFace,
    });
    setLayout(plan.layout);
    setUnplacedIds(plan.unplacedAssetIds);
    setIncompatibleIds(plan.incompatibleAssetIds);
    setError(plan.insufficientSpaceMessage);
    if (plan.unplacedAssetIds.length === 0 && plan.targetFace) {
      setFaceIdx(resolveTargetFaceIndex(plan.layout, plan.targetFace));
    }
  };

  useEffect(() => {
    if (aspectSig === prevAspectRef.current) return;
    prevAspectRef.current = aspectSig;
    if (initialLayout || manualEditRef.current) return;
    const built = tryBuildSmartPaperLayout(configs, pageCounts, customPaperSizes, {
      combinedAssetIds: combinedIds,
      standardCardAssetIds: cardIds,
      cropsByAsset,
      aspectRatiosByAsset: aspectRatios,
    });
    const wasClean = JSON.stringify(layout) === baselineJson;
    if (built.layout) {
      setLayout(built.layout);
      if (wasClean) setBaselineJson(JSON.stringify(built.layout));
    }
    setError(built.error);
  }, [aspectSig]);

  useEffect(() => {
    if (!layout) return;
    if (layout.sources.some((s) => !configs.some((c) => c.assetId === s.assetId))) {
      const built = tryBuildSmartPaperLayout(configs, pageCounts, customPaperSizes, {
        combinedAssetIds: combinedIds,
        standardCardAssetIds: cardIds,
        cropsByAsset,
        aspectRatiosByAsset: aspectRatios,
      });
      if (built.layout) setLayout(built.layout);
      setError(built.error);
      setUnplacedIds([]);
      setIncompatibleIds([]);
      return;
    }
    const added = configs
      .filter((c) => !layout.sources.some((s) => s.assetId === c.assetId))
      .map((c) => c.assetId);
    if (added.length > 0) {
      applyAddedIds(added, pendingMode ?? 'different_page');
      setPendingMode(null);
    }
  }, [configs]);

  const resetFromClean = () => {
    manualEditRef.current = false;
    setUnplacedIds([]);
    setIncompatibleIds([]);
    const built = tryBuildSmartPaperLayout(configs, pageCounts, customPaperSizes, {
      combinedAssetIds: combinedIds,
      standardCardAssetIds: cardIds,
      cropsByAsset: new Map(),
      aspectRatiosByAsset: aspectRatios,
    });
    if (built.layout) setLayout(built.layout);
    setError(built.error);
  };

  return {
    faces,
    safeFaceIdx,
    validation,
    unplacedIds,
    incompatibleIds,
    setUnplacedIds,
    setPendingMode,
    applyAddedIds,
    resetFromClean,
  };
}
