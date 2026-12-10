'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DocumentPrintConfig, SmartPaperLayout } from '@snapprint/contracts';
import { WorkflowFeedback } from './document-print-workflow-helpers';
import { buildWorkflowSelectionKey } from './smart-paper-sheet-labels';

type TargetSpec = Pick<DocumentPrintConfig, 'paperSize' | 'colorMode' | 'sides'>;

export function useSmartPaperWorkflow(
  activeConfigs: DocumentPrintConfig[],
  pageCounts: Record<string, number>,
  setFeedback: (fb: WorkflowFeedback | null) => void,
  onRemoveAsset?: (assetId: string) => void,
  onSyncLayoutConfigs?: (layout: SmartPaperLayout) => DocumentPrintConfig[],
  onInheritUploadSpec?: (assetId: string, spec: TargetSpec) => void
) {
  const [previewAssetId, setPreviewAssetId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [pendingAddAssetId, setPendingAddAssetId] = useState<string | null>(null);
  const [initialAddMode, setInitialAddMode] = useState<'same_page' | 'different_page' | null>(null);
  const [activePageNumber, setActivePageNumber] = useState(1);
  const editorOpenRef = useRef(editorOpen);
  editorOpenRef.current = editorOpen;
  const draftAddedIdsRef = useRef<Set<string>>(new Set());
  const pendingSpecRef = useRef<TargetSpec | null>(null);
  const cancelHookRef = useRef<(() => void) | null>(null);
  const [layoutSel, setLayoutSel] = useState<{ key: string; layout: SmartPaperLayout } | null>(
    null
  );
  const layoutSelRef = useRef(layoutSel);
  layoutSelRef.current = layoutSel;
  const uploadTriggerRef = useRef<(() => void) | null>(null);
  const selectionKey = useMemo(
    () => buildWorkflowSelectionKey(activeConfigs, pageCounts),
    [activeConfigs, pageCounts]
  );
  const selectionKeyRef = useRef(selectionKey);
  selectionKeyRef.current = selectionKey;

  useEffect(() => {
    if (editorOpen || pendingAddAssetId || initialAddMode) return;
    if (layoutSel && layoutSel.key !== selectionKey) {
      setLayoutSel(null);
      setFeedback({
        kind: 'success',
        message: 'Print settings or documents changed; custom page layout was cleared.',
      });
    }
  }, [layoutSel, selectionKey, editorOpen, pendingAddAssetId, initialAddMode, setFeedback]);

  const handleAssetUploaded = useCallback(
    (assetId: string) => {
      if (editorOpenRef.current) {
        draftAddedIdsRef.current.add(assetId);
        if (pendingSpecRef.current) {
          onInheritUploadSpec?.(assetId, pendingSpecRef.current);
          pendingSpecRef.current = null;
        }
        return;
      }
      if (layoutSelRef.current) {
        draftAddedIdsRef.current.add(assetId);
        setPendingAddAssetId(assetId);
        return;
      }
      setPreviewAssetId((current) => current ?? assetId);
    },
    [onInheritUploadSpec]
  );
  const applyLayout = useCallback(
    (layout: SmartPaperLayout) => {
      draftAddedIdsRef.current.clear();
      pendingSpecRef.current = null;
      setInitialAddMode(null);
      const next = onSyncLayoutConfigs ? onSyncLayoutConfigs(layout) : activeConfigs;
      const counts = Object.fromEntries(next.map((c) => [c.assetId, pageCounts[c.assetId] ?? 1]));
      const nextKey = buildWorkflowSelectionKey(next, counts);
      selectionKeyRef.current = nextKey;
      setLayoutSel({ key: nextKey, layout });
      setEditorOpen(false);
    },
    [onSyncLayoutConfigs, activeConfigs, pageCounts]
  );

  const clearDraftState = () => {
    draftAddedIdsRef.current.clear();
    pendingSpecRef.current = null;
    setInitialAddMode(null);
    setEditorOpen(false);
  };
  const stableActions = useMemo(
    () => ({
      closeEditor: () => {
        draftAddedIdsRef.current.forEach((id) => onRemoveAsset?.(id));
        clearDraftState();
      },
      prepareInEditorUpload: (spec: TargetSpec | undefined, onCancel: () => void) => {
        pendingSpecRef.current = spec ?? null;
        cancelHookRef.current = onCancel;
      },
      notifyPickerCancelled: () => {
        pendingSpecRef.current = null;
        cancelHookRef.current?.();
        cancelHookRef.current = null;
      },
      resolvePendingAdd: (mode: 'same_page' | 'different_page') => {
        setInitialAddMode(mode);
        setPendingAddAssetId(null);
        setEditorOpen(true);
      },
      cancelPendingAdd: () =>
        setPendingAddAssetId(
          (c) => (c && (draftAddedIdsRef.current.delete(c), onRemoveAsset?.(c)), null)
        ),
      registerUploadTrigger: (fn: () => void) => {
        uploadTriggerRef.current = fn;
      },
      triggerUpload: () => uploadTriggerRef.current?.(),
      resetSmartPaper: () => {
        clearDraftState();
        setPreviewAssetId(null);
        setPendingAddAssetId(null);
        setActivePageNumber(1);
        setLayoutSel(null);
      },
    }),
    [onRemoveAsset]
  );

  return {
    previewAssetId,
    setPreviewAssetId,
    editorOpen,
    setEditorOpen,
    smartPaperLayout: layoutSel?.key === selectionKey ? layoutSel.layout : undefined,
    editorInitialLayout:
      editorOpen || pendingAddAssetId || initialAddMode ? layoutSel?.layout : undefined,
    pendingAddAssetId,
    initialAddMode,
    activePageNumber,
    setActivePageNumber,
    handleAssetUploaded,
    applyLayout,
    ...stableActions,
  };
}
