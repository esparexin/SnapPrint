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
  const pendingModeRef = useRef<'same_page' | 'different_page' | null>(initialAddMode ?? null);
  const latestRef = useRef({ input, activeFace });
  latestRef.current = { input, activeFace };
  const setPendingMode = (mode: 'same_page' | 'different_page' | null) => {
    pendingModeRef.current = mode;
  };
  const aspectSig = computeAspectRatioSignature(aspectRatios);
  const prevAspectRef = useRef(aspectSig);

  const applyAddedIds = (ids: readonly string[], mode: 'same_page' | 'different_page') => {
    const { input: cur, activeFace: face } = latestRef.current;
    if (!cur.layout || ids.length === 0) return;
    const plan = planAddDocumentsToLayout({
      baseLayout: cur.layout,
      configs: cur.configs,
      pageCounts: cur.pageCounts,
      customPaperSizes: cur.customPaperSizes,
      aspectRatios: cur.aspectRatios,
      cardIds: cur.cardIds,
      cropsByAsset: cur.cropsByAsset,
      newAssetIds: ids,
      mode,
      targetFace: face,
    });
    setLayout(plan.layout);
    setUnplacedIds(plan.unplacedAssetIds);
    setIncompatibleIds(plan.incompatibleAssetIds);
    setError(plan.insufficientSpaceMessage);
    if (plan.unplacedAssetIds.length === 0 && plan.targetFace)
      setFaceIdx(resolveTargetFaceIndex(plan.layout, plan.targetFace));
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
    const cur = latestRef.current.input;
    if (!cur.layout) return;
    if (cur.layout.sources.some((s) => !cur.configs.some((c) => c.assetId === s.assetId))) {
      const built = tryBuildSmartPaperLayout(cur.configs, cur.pageCounts, cur.customPaperSizes, {
        combinedAssetIds: combinedIds,
        standardCardAssetIds: cur.cardIds,
        cropsByAsset: cur.cropsByAsset,
        aspectRatiosByAsset: cur.aspectRatios,
      });
      if (built.layout) setLayout(built.layout);
      setError(built.error);
      setUnplacedIds([]);
      return setIncompatibleIds([]);
    }
    const added = cur.configs
      .filter((c) => !cur.layout!.sources.some((s) => s.assetId === c.assetId))
      .map((c) => c.assetId);
    if (added.length > 0) {
      applyAddedIds(added, pendingModeRef.current ?? 'different_page');
      pendingModeRef.current = null;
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
