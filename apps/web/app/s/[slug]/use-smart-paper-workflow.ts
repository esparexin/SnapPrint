'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DocumentPrintConfig, SmartPaperLayout } from '@snapprint/contracts';
import { WorkflowFeedback } from './document-print-workflow-helpers';

export function useSmartPaperWorkflow(
  activeConfigs: DocumentPrintConfig[],
  pageCounts: Record<string, number>,
  setFeedback: (fb: WorkflowFeedback | null) => void,
  onRemoveAsset?: (assetId: string) => void
) {
  const [previewAssetId, setPreviewAssetId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [pendingAddAssetId, setPendingAddAssetId] = useState<string | null>(null);
  const [initialAddMode, setInitialAddMode] = useState<'same_page' | 'different_page' | null>(null);
  const editorOpenRef = useRef(editorOpen);
  editorOpenRef.current = editorOpen;
  const draftAddedIdsRef = useRef<Set<string>>(new Set());
  const [layoutSelection, setLayoutSelection] = useState<{
    key: string;
    layout: SmartPaperLayout;
  } | null>(null);
  const layoutSelectionRef = useRef(layoutSelection);
  layoutSelectionRef.current = layoutSelection;
  const uploadTriggerRef = useRef<(() => void) | null>(null);

  const selectionKey = useMemo(
    () => `${JSON.stringify(activeConfigs)}:${JSON.stringify(pageCounts)}`,
    [activeConfigs, pageCounts]
  );
  const selectionKeyRef = useRef(selectionKey);
  selectionKeyRef.current = selectionKey;

  useEffect(() => {
    if (editorOpen || pendingAddAssetId || initialAddMode) return;
    if (layoutSelection && layoutSelection.key !== selectionKey) {
      setLayoutSelection(null);
      setFeedback({
        kind: 'success',
        message: 'Print settings or documents changed; custom page layout was cleared.',
      });
    }
  }, [layoutSelection, selectionKey, editorOpen, pendingAddAssetId, initialAddMode, setFeedback]);

  const smartPaperLayout =
    layoutSelection?.key === selectionKey ? layoutSelection.layout : undefined;
  const editorInitialLayout =
    editorOpen || pendingAddAssetId || initialAddMode ? layoutSelection?.layout : undefined;

  const handleAssetUploaded = useCallback((assetId: string) => {
    if (editorOpenRef.current) {
      draftAddedIdsRef.current.add(assetId);
      return;
    }
    if (layoutSelectionRef.current) {
      draftAddedIdsRef.current.add(assetId);
      setPendingAddAssetId(assetId);
      return;
    }
    setPreviewAssetId((current) => current ?? assetId);
  }, []);

  const applyLayout = useCallback((layout: SmartPaperLayout) => {
    draftAddedIdsRef.current.clear();
    setInitialAddMode(null);
    setLayoutSelection({ key: selectionKeyRef.current, layout });
    setEditorOpen(false);
  }, []);

  const closeEditor = useCallback(() => {
    if (draftAddedIdsRef.current.size > 0) {
      draftAddedIdsRef.current.forEach((id) => onRemoveAsset?.(id));
      draftAddedIdsRef.current.clear();
    }
    setInitialAddMode(null);
    setEditorOpen(false);
  }, [onRemoveAsset]);

  const clearLayout = useCallback(() => {
    draftAddedIdsRef.current.clear();
    setInitialAddMode(null);
    setLayoutSelection(null);
    setEditorOpen(false);
  }, []);

  return {
    previewAssetId,
    setPreviewAssetId,
    editorOpen,
    setEditorOpen,
    smartPaperLayout,
    editorInitialLayout,
    pendingAddAssetId,
    initialAddMode,
    handleAssetUploaded,
    applyLayout,
    closeEditor,
    clearLayout,
    resolvePendingAdd: useCallback((mode: 'same_page' | 'different_page') => {
      setInitialAddMode(mode);
      setPendingAddAssetId(null);
      setEditorOpen(true);
    }, []),
    cancelPendingAdd: useCallback(() => {
      setPendingAddAssetId((curr) => {
        if (curr) {
          draftAddedIdsRef.current.delete(curr);
          onRemoveAsset?.(curr);
        }
        return null;
      });
    }, [onRemoveAsset]),
    registerUploadTrigger: useCallback((fn: () => void) => {
      uploadTriggerRef.current = fn;
    }, []),
    triggerUpload: useCallback(() => {
      uploadTriggerRef.current?.();
    }, []),
    resetSmartPaper: useCallback(() => {
      draftAddedIdsRef.current.clear();
      setPreviewAssetId(null);
      setPendingAddAssetId(null);
      setInitialAddMode(null);
      setEditorOpen(false);
      setLayoutSelection(null);
    }, []),
  };
}

export function useSmartPaperBackGuard(
  dirtyRef: React.MutableRefObject<boolean>,
  closeRef: React.MutableRefObject<() => void>,
  onPromptExit: () => void
) {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    window.history.pushState({ smartPaperEditor: true }, '');
    const onPopState = () => {
      if (dirtyRef.current) {
        window.history.pushState({ smartPaperEditor: true }, '');
        onPromptExit();
      } else closeRef.current();
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [dirtyRef, closeRef, onPromptExit]);
}
