'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DocumentPrintConfig,
  SmartPaperLayout,
  StudioPrintRatesContract,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import { UploadedDocInfo } from './document-print-workflow-helpers';
import type { UploadItem } from './photo-item-card';
import { deriveStorefrontWorkflowState, StorefrontStage } from './storefront-workflow-state';

export function useStorefrontNavigation(params: {
  items: readonly UploadItem[];
  docs: readonly UploadedDocInfo[];
  activeConfigs: readonly DocumentPrintConfig[];
  pageCounts: Record<string, number>;
  capabilities?: StudioPublicCapabilities;
  printRates?: StudioPrintRatesContract;
  smartPaperLayout?: SmartPaperLayout;
  isEditorOpen: boolean;
}) {
  const {
    items,
    docs,
    activeConfigs,
    pageCounts,
    capabilities,
    printRates,
    smartPaperLayout,
    isEditorOpen,
  } = params;
  const [requestedStage, setRequestedStage] = useState<StorefrontStage | null>(null);
  const [requestedAssetId, setRequestedAssetId] = useState<string | null>(null);
  const prevDocIdsRef = useRef<string[]>([]);
  const pendingAdvanceRef = useRef(false);

  const workflow = useMemo(
    () =>
      deriveStorefrontWorkflowState({
        items,
        docs,
        activeConfigs,
        pageCounts,
        capabilities,
        printRates,
        smartPaperLayout,
        requestedStage,
        requestedAssetId,
      }),
    [
      items,
      docs,
      activeConfigs,
      pageCounts,
      capabilities,
      printRates,
      smartPaperLayout,
      requestedStage,
      requestedAssetId,
    ]
  );

  useEffect(() => {
    const prevIds = prevDocIdsRef.current;
    const currentIds = docs.map((d) => d.assetId);
    const addedIds = currentIds.filter((id) => !prevIds.includes(id));
    prevDocIdsRef.current = currentIds;

    if (currentIds.length === 0) {
      pendingAdvanceRef.current = workflow.hasUploading;
      setRequestedStage('upload');
      setRequestedAssetId(null);
      return;
    }
    if (addedIds.length > 0 && !isEditorOpen) {
      setRequestedAssetId(addedIds[0]!);
      if (requestedStage !== 'configure') pendingAdvanceRef.current = true;
    }
    if (pendingAdvanceRef.current && !workflow.hasUploading) {
      pendingAdvanceRef.current = false;
      setRequestedStage('configure');
    }
  }, [docs, isEditorOpen, requestedStage, workflow.hasUploading]);

  const selectStage = useCallback(
    (next: StorefrontStage) => {
      if (next === 'preview' && !workflow.canOpenPreview) return;
      if (next === 'order' && !workflow.canOpenOrder) return;
      if (next !== 'upload' && docs.length === 0) return;
      setRequestedStage(next);
    },
    [docs.length, workflow.canOpenOrder, workflow.canOpenPreview]
  );

  const selectItem = useCallback((assetId: string) => setRequestedAssetId(assetId), []);
  const editItemInConfigure = useCallback((assetId: string) => {
    setRequestedAssetId(assetId);
    setRequestedStage('configure');
  }, []);

  const handleContinue = useCallback(() => {
    if (!workflow.canContinueFromStage) return;
    if (workflow.stage === 'upload') setRequestedStage('configure');
    else if (workflow.stage === 'configure') {
      if (workflow.nextIncompleteAssetId) setRequestedAssetId(workflow.nextIncompleteAssetId);
      else if (workflow.canOpenPreview) setRequestedStage('preview');
    } else if (workflow.stage === 'preview' && workflow.canOpenOrder) {
      setRequestedStage('order');
    }
  }, [workflow]);

  const handleBack = useCallback(() => {
    if (workflow.backStage) setRequestedStage(workflow.backStage);
  }, [workflow.backStage]);

  const resetNavigation = useCallback(() => {
    prevDocIdsRef.current = [];
    pendingAdvanceRef.current = false;
    setRequestedStage('upload');
    setRequestedAssetId(null);
  }, []);

  return {
    workflow,
    selectStage,
    selectItem,
    editItemInConfigure,
    handleContinue,
    handleBack,
    resetNavigation,
  };
}
