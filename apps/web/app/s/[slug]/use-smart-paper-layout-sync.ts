'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { planAddDocumentsToLayout, resolveSmartPaperOutputGroups } from '@snapprint/domain';
import { removeAssetsFromLayout } from './smart-paper-layout-builder';
import type { SmartPaperSyncInput } from './smart-paper-layout-mutations';
import { listLayoutSheetFaces, resolveTargetFaceIndex } from './smart-paper-sheet-labels';
import {
  computeAspectRatioSignature,
  tryBuildSmartPaperLayout,
  validateAdjustmentLayout,
} from './smart-paper-ui-helpers';

type TargetFace = { groupId: string; sheetNumber: number; side: 'front' | 'back' };

export function useSmartPaperLayoutSync(input: SmartPaperSyncInput) {
  const { docs, initialAddMode, initialTargetFace, layout } = input;
  const { configs, pageCounts, customPaperSizes, aspectRatios, faceIdx } = input;
  const { setLayout, setError, setFaceIdx, setSelectedIdx } = input;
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
  const pendingFaceRef = useRef<TargetFace | undefined>(initialTargetFace);
  const handledAddSigRef = useRef<string | null>(null);
  const latestRef = useRef({ input, activeFace });
  latestRef.current = { input, activeFace };

  const setPendingAdd = (mode: 'same_page' | 'different_page' | null, face?: TargetFace) => {
    pendingModeRef.current = mode;
    pendingFaceRef.current = face;
  };
  const aspectSig = computeAspectRatioSignature(aspectRatios);
  const prevAspectRef = useRef(aspectSig);

  const applyAddedIds = (
    ids: readonly string[],
    mode: 'same_page' | 'different_page',
    faceOverride?: TargetFace
  ) => {
    const { input: cur, activeFace: face } = latestRef.current;
    if (!cur.layout || ids.length === 0) return;
    cur.manualEditRef.current = true;
    const prevCount = cur.layout.placements.length;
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
      targetFace: faceOverride ?? face,
    });
    setLayout(plan.layout);
    setUnplacedIds(plan.unplacedAssetIds);
    setIncompatibleIds(plan.incompatibleAssetIds);
    setError(plan.insufficientSpaceMessage);
    if (plan.unplacedAssetIds.length === 0) {
      if (plan.targetFace) setFaceIdx(resolveTargetFaceIndex(plan.layout, plan.targetFace));
      const newIdx = plan.layout.placements.findIndex(
        (p, i) => i >= prevCount || ids.includes(p.assetId)
      );
      if (newIdx >= 0) setSelectedIdx?.(newIdx);
    }
  };

  useEffect(() => {
    if (aspectSig === prevAspectRef.current) return;
    prevAspectRef.current = aspectSig;
    const cur = latestRef.current.input;
    if (cur.initialLayout || cur.manualEditRef.current) return;
    const built = tryBuildSmartPaperLayout(cur.configs, cur.pageCounts, cur.customPaperSizes, {
      combinedAssetIds: cur.combinedIds,
      standardCardAssetIds: cur.cardIds,
      cropsByAsset: cur.cropsByAsset,
      aspectRatiosByAsset: cur.aspectRatios,
    });
    const wasClean = JSON.stringify(cur.layout) === cur.baselineJson;
    if (built.layout) {
      cur.setLayout(built.layout);
      if (wasClean) cur.setBaselineJson(JSON.stringify(built.layout));
    }
    cur.setError(built.error);
  }, [aspectSig]);

  useEffect(() => {
    const cur = latestRef.current.input;
    if (!cur.layout) return;
    const removed = cur.layout.sources
      .map((s) => s.assetId)
      .filter((id) => !cur.configs.some((c) => c.assetId === id));
    if (removed.length > 0) {
      setLayout(removeAssetsFromLayout(cur.layout, removed));
      setUnplacedIds((p) => p.filter((id) => cur.configs.some((c) => c.assetId === id)));
      setIncompatibleIds((p) => p.filter((id) => cur.configs.some((c) => c.assetId === id)));
      return;
    }
    const added = cur.configs
      .filter((c) => !cur.layout!.sources.some((s) => s.assetId === c.assetId))
      .map((c) => c.assetId);
    if (added.length === 0) {
      handledAddSigRef.current = null;
      return;
    }
    const addSig = added.join(',');
    if (handledAddSigRef.current === addSig) return;
    handledAddSigRef.current = addSig;
    const mode = pendingModeRef.current;
    const face = pendingFaceRef.current;
    pendingModeRef.current = null;
    pendingFaceRef.current = undefined;
    if (!mode) {
      setUnplacedIds((prev) => Array.from(new Set([...prev, ...added])));
      setError('Choose Same Page or Different Page to place the added document.');
      return;
    }
    applyAddedIds(added, mode, face);
  }, [configs]);

  return {
    faces,
    safeFaceIdx,
    activeFace,
    validation,
    unplacedIds,
    incompatibleIds,
    setUnplacedIds,
    setPendingAdd,
    applyAddedIds,
  };
}
