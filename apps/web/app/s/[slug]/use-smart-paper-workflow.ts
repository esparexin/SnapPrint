'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DocumentPrintConfig, SmartPaperLayout } from '@snapprint/contracts';
import {
  readWorkflowDraft,
  reconcileWorkflowDraft,
  type WorkflowDraftScope,
  writeWorkflowDraft,
} from '../../../src/storefront-draft-storage';
import {
  createSmartPaperStableActions,
  filterSmartPaperImageConfigs,
  resolveUploadedAssetAction,
  UploadedDocInfo,
  WorkflowFeedback,
} from './document-print-workflow-helpers';
import {
  buildAppliedLayoutSelection,
  buildWorkflowSelectionKey,
  createWorkflowRefs,
} from './smart-paper-sheet-labels';

type TargetSpec = Pick<DocumentPrintConfig, 'paperSize' | 'colorMode' | 'sides'>;

export function useSmartPaperWorkflow(
  activeConfigs: DocumentPrintConfig[],
  pageCounts: Record<string, number>,
  setFeedback: (fb: WorkflowFeedback | null) => void,
  onRemoveAsset?: (assetId: string) => void,
  onSyncLayoutConfigs?: (layout: SmartPaperLayout) => DocumentPrintConfig[],
  onInheritUploadSpec?: (assetId: string, spec: TargetSpec) => void,
  draftScope?: WorkflowDraftScope,
  docs?: UploadedDocInfo[]
) {
  const [previewAssetId, setPreviewAssetId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [pendingAddAssetId, setPendingAddAssetId] = useState<string | null>(null);
  const [initialAddMode, setInitialAddMode] = useState<'same_page' | 'different_page' | null>(null);
  const [activePageNumber, setActivePageNumber] = useState(1);
  const [layoutSel, setLayoutSel] = useState(() => readWorkflowDraft(draftScope));
  const refs = useRef(createWorkflowRefs(editorOpen, layoutSel, draftScope));
  refs.current.editorOpen = editorOpen;
  refs.current.layoutSel = layoutSel;
  refs.current.scope = draftScope;
  const { spConfigs, spPageCounts } = useMemo(
    () => filterSmartPaperImageConfigs(activeConfigs, pageCounts, docs),
    [activeConfigs, pageCounts, docs]
  );
  const selectionKey = useMemo(
    () => buildWorkflowSelectionKey(spConfigs, spPageCounts),
    [spConfigs, spPageCounts]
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
      activeConfigs: spConfigs,
      pageCounts: spPageCounts,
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
    spConfigs,
    spPageCounts,
    setFeedback,
  ]);

  const handleAssetUploaded = useCallback(
    (assetId: string, isImage = true) =>
      resolveUploadedAssetAction({
        refs,
        assetId,
        isImage,
        onInheritUploadSpec,
        setPendingAddAssetId,
        setPreviewAssetId,
      }),
    [onInheritUploadSpec]
  );
  const applyLayout = useCallback(
    (layout: SmartPaperLayout) => {
      clearTransient();
      const next = onSyncLayoutConfigs ? onSyncLayoutConfigs(layout) : activeConfigs;
      const nextSel = buildAppliedLayoutSelection(layout, next, pageCounts);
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
