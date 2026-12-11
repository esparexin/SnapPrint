'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DocumentPrintConfig, SmartPaperLayout } from '@snapprint/contracts';
import {
  readWorkflowDraft,
  reconcileWorkflowDraft,
  type WorkflowDraftScope,
  writeWorkflowDraft,
} from '../../../src/storefront-draft-storage';
import { createSmartPaperStableActions, WorkflowFeedback } from './document-print-workflow-helpers';
import { buildWorkflowSelectionKey } from './smart-paper-sheet-labels';

type TargetSpec = Pick<DocumentPrintConfig, 'paperSize' | 'colorMode' | 'sides'>;

export function useSmartPaperWorkflow(
  activeConfigs: DocumentPrintConfig[],
  pageCounts: Record<string, number>,
  setFeedback: (fb: WorkflowFeedback | null) => void,
  onRemoveAsset?: (assetId: string) => void,
  onSyncLayoutConfigs?: (layout: SmartPaperLayout) => DocumentPrintConfig[],
  onInheritUploadSpec?: (assetId: string, spec: TargetSpec) => void,
  draftScope?: WorkflowDraftScope
) {
  const [previewAssetId, setPreviewAssetId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [pendingAddAssetId, setPendingAddAssetId] = useState<string | null>(null);
  const [initialAddMode, setInitialAddMode] = useState<'same_page' | 'different_page' | null>(null);
  const [activePageNumber, setActivePageNumber] = useState(1);
  const [layoutSel, setLayoutSel] = useState(() => readWorkflowDraft(draftScope));
  const refs = useRef({
    editorOpen,
    layoutSel,
    scope: draftScope,
    prevScope: draftScope ? `${draftScope.slug}:${draftScope.sessionId}` : '',
    hadDocs: Boolean(draftScope?.hasDocs),
    added: new Set<string>(),
    spec: null as TargetSpec | null,
    onCancel: null as (() => void) | null,
    upload: null as (() => void) | null,
  });
  refs.current.editorOpen = editorOpen;
  refs.current.layoutSel = layoutSel;
  refs.current.scope = draftScope;
  const selectionKey = useMemo(
    () => buildWorkflowSelectionKey(activeConfigs, pageCounts),
    [activeConfigs, pageCounts]
  );

  const clearTransient = useCallback(() => {
    refs.current.added.clear();
    refs.current.spec = null;
    setInitialAddMode(null);
    setEditorOpen(false);
  }, []);

  useEffect(() => {
    reconcileWorkflowDraft({
      refs,
      layoutSel,
      selectionKey,
      activeConfigs,
      pageCounts,
      paused: Boolean(editorOpen || pendingAddAssetId || initialAddMode),
      setLayoutSel,
      onCleared: () =>
        setFeedback({
          kind: 'success',
          message: 'Print settings or documents changed; custom page layout was cleared.',
        }),
    });
  }, [
    draftScope?.slug,
    draftScope?.sessionId,
    draftScope?.hasDocs,
    layoutSel,
    selectionKey,
    editorOpen,
    pendingAddAssetId,
    initialAddMode,
    activeConfigs,
    pageCounts,
    setFeedback,
  ]);

  const handleAssetUploaded = useCallback(
    (assetId: string) => {
      if (refs.current.editorOpen) {
        refs.current.added.add(assetId);
        if (refs.current.spec) onInheritUploadSpec?.(assetId, refs.current.spec);
        refs.current.spec = null;
        return;
      }
      if (refs.current.layoutSel) {
        refs.current.added.add(assetId);
        setPendingAddAssetId(assetId);
        return;
      }
      setPreviewAssetId((c) => c ?? assetId);
    },
    [onInheritUploadSpec]
  );
  const applyLayout = useCallback(
    (layout: SmartPaperLayout) => {
      clearTransient();
      const next = onSyncLayoutConfigs ? onSyncLayoutConfigs(layout) : activeConfigs;
      const counts = Object.fromEntries(next.map((c) => [c.assetId, pageCounts[c.assetId] ?? 1]));
      const nextSel = { key: buildWorkflowSelectionKey(next, counts), layout };
      setLayoutSel(nextSel);
      writeWorkflowDraft(refs.current.scope, nextSel);
    },
    [clearTransient, onSyncLayoutConfigs, activeConfigs, pageCounts]
  );
  const actions = useMemo(
    () =>
      createSmartPaperStableActions({
        refs,
        clearTransient,
        onRemoveAsset,
        setInitialAddMode,
        setPendingAddAssetId,
        setEditorOpen,
        setPreviewAssetId,
        setActivePageNumber,
        clearLayout: (sc) => {
          setLayoutSel(null);
          writeWorkflowDraft(sc, null);
        },
      }),
    [clearTransient, onRemoveAsset]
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
    ...actions,
  };
}
