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
  const [configureExpanded, setConfigureExpanded] = useState(true);
  const prevDocIdsRef = useRef<string[]>([]);
  const pendingAdvanceRef = useRef(false);

  const wfInput = {
    items,
    docs,
    activeConfigs,
    pageCounts,
    capabilities,
    printRates,
    smartPaperLayout,
    requestedStage,
    requestedAssetId,
    configureExpanded,
  };
  const workflow = useMemo(
    () => deriveStorefrontWorkflowState(wfInput),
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
      configureExpanded,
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
      setConfigureExpanded(true);
      return;
    }
    if (addedIds.length > 0 && !isEditorOpen) {
      setRequestedAssetId(addedIds[0]!);
      setConfigureExpanded(true);
      if (requestedStage !== 'configure') pendingAdvanceRef.current = true;
    }
    if (pendingAdvanceRef.current && !workflow.hasUploading) {
      pendingAdvanceRef.current = false;
      setRequestedStage('configure');
      setConfigureExpanded(true);
    }
  }, [docs, isEditorOpen, requestedStage, workflow.hasUploading]);

  const selectItem = useCallback((assetId: string) => {
    setRequestedAssetId(assetId);
    setConfigureExpanded(true);
  }, []);
  const editItemInConfigure = useCallback((assetId: string) => {
    setRequestedAssetId(assetId);
    setRequestedStage('configure');
    setConfigureExpanded(true);
  }, []);
  const collapseConfigure = useCallback(() => setConfigureExpanded(false), []);

  const handleContinue = useCallback(() => {
    if (!workflow.canContinueFromStage) return;
    if (workflow.stage === 'upload') {
      setRequestedStage('configure');
      setConfigureExpanded(true);
    } else if (workflow.stage === 'configure') {
      if (!workflow.isConfigureExpanded && docs.length > 1) {
        if (workflow.incompleteAssetIds[0]) {
          setRequestedAssetId(workflow.incompleteAssetIds[0]);
          setConfigureExpanded(true);
        } else if (workflow.canOpenPreview) setRequestedStage('preview');
      } else if (workflow.nextIncompleteAssetId)
        setRequestedAssetId(workflow.nextIncompleteAssetId);
      else if (workflow.canOpenPreview) setRequestedStage('preview');
    } else if (workflow.stage === 'preview' && workflow.canOpenOrder) setRequestedStage('order');
  }, [docs.length, workflow]);

  const handleBack = useCallback(() => {
    if (workflow.stage === 'configure' && docs.length > 1 && workflow.isConfigureExpanded) {
      setConfigureExpanded(false);
      return;
    }
    if (workflow.backStage) setRequestedStage(workflow.backStage);
  }, [docs.length, workflow.backStage, workflow.isConfigureExpanded, workflow.stage]);

  const resetNavigation = useCallback(() => {
    prevDocIdsRef.current = [];
    pendingAdvanceRef.current = false;
    setRequestedStage('upload');
    setRequestedAssetId(null);
    setConfigureExpanded(true);
  }, []);

  return {
    workflow,
    selectItem,
    editItemInConfigure,
    collapseConfigure,
    handleContinue,
    handleBack,
    resetNavigation,
  };
}
