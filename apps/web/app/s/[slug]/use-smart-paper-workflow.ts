'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DocumentPrintConfig, SmartPaperLayout } from '@snapprint/contracts';
import {
  readWorkflowDraft,
  type WorkflowDraftScope,
  writeWorkflowDraft,
} from '../../../src/storefront-draft-storage';
import * as h from './document-print-workflow-helpers';
import type { LayoutOrientationUpdate } from './storefront-document-actions';

type TargetSpec = Pick<DocumentPrintConfig, 'paperSize' | 'colorMode' | 'sides'>;

export function useSmartPaperWorkflow(
  activeConfigs: DocumentPrintConfig[],
  pageCounts: Record<string, number>,
  setFeedback: (fb: h.WorkflowFeedback | null) => void,
  onRemoveAsset?: (assetId: string) => void,
  onSyncLayoutConfigs?: (
    layout: SmartPaperLayout,
    excludeIds?: ReadonlySet<string>,
    orientationUpdate?: LayoutOrientationUpdate
  ) => void,
  onInheritUploadSpec?: (assetId: string, spec: TargetSpec) => void,
  draftScope?: WorkflowDraftScope,
  docs?: h.UploadedDocInfo[]
) {
  const [previewAssetId, setPreviewAssetId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [pendingAddQueue, setPendingAddQueue] = useState<string[]>([]);
  const [initialAddMode, setInitialAddMode] = useState<'same_page' | 'different_page' | null>(null);
  const [activePageNumber, setActivePageNumber] = useState(1);
  const [layoutSel, setLayoutSel] = useState(() => readWorkflowDraft(draftScope));
  const refs = useRef(h.createWorkflowRefs(editorOpen, layoutSel, draftScope));
  const exKey = h.syncWorkflowRefState(
    refs,
    editorOpen,
    layoutSel,
    draftScope,
    pendingAddQueue,
    docs
  );
  const { spConfigs, spPageCounts } = useMemo(
    () => h.buildSmartPaperFilterState(activeConfigs, pageCounts, docs, exKey),
    [activeConfigs, pageCounts, docs, exKey]
  );
  const workflowKinds = useMemo(() => h.buildWorkflowKindMap(docs), [docs]);
  const clearTransient = useCallback(() => {
    refs.current.added.clear();
    refs.current.spec = null;
    setInitialAddMode(null);
    setEditorOpen(false);
  }, []);
  const paused = Boolean(editorOpen || pendingAddQueue.length > 0 || initialAddMode);
  const scopeKey = draftScope
    ? `${draftScope.slug}:${draftScope.sessionId}:${draftScope.hasDocs}`
    : '';

  useEffect(() => {
    h.runSmartPaperReconcile({
      refs,
      layoutSel,
      activeConfigs: spConfigs,
      pageCounts: spPageCounts,
      workflowKinds,
      paused,
      setLayoutSel,
      setFeedback,
    });
  }, [scopeKey, layoutSel, paused, spConfigs, spPageCounts, workflowKinds, setFeedback]);

  const handleAssetUploaded = useCallback(
    (assetId: string, isImage = true) =>
      h.resolveUploadedAssetAction({
        refs,
        assetId,
        isImage,
        onInheritUploadSpec,
        enqueuePendingAdd: (id) => setPendingAddQueue((q) => (q.includes(id) ? q : [...q, id])),
        setPreviewAssetId,
      }),
    [onInheritUploadSpec]
  );
  const saveLayout = useCallback(
    (layout: SmartPaperLayout, orientationUpdate?: LayoutOrientationUpdate) => {
      onSyncLayoutConfigs?.(layout, new Set(refs.current.pendingQueue), orientationUpdate);
      const nextSel = { layout };
      setLayoutSel(nextSel);
      writeWorkflowDraft(refs.current.scope, nextSel);
    },
    [onSyncLayoutConfigs]
  );
  const applyLayout = (layout: SmartPaperLayout) => {
    clearTransient();
    saveLayout(layout);
  };
  const actions = useMemo(
    () =>
      h.createSmartPaperStableActions({
        refs,
        clearTransient,
        onRemoveAsset,
        setInitialAddMode,
        setPendingAddQueue,
        setEditorOpen,
        setPreviewAssetId,
        setActivePageNumber,
        clearLayout: (sc) => (setLayoutSel(null), writeWorkflowDraft(sc, null)),
      }),
    [clearTransient, onRemoveAsset]
  );
  return {
    previewAssetId,
    setPreviewAssetId,
    editorOpen,
    setEditorOpen,
    smartPaperLayout:
      layoutSel &&
      layoutSel.layout.sources.every((source) => spPageCounts[source.assetId] !== undefined)
        ? layoutSel.layout
        : undefined,
    editorInitialLayout: paused ? layoutSel?.layout : undefined,
    pendingAddAssetId: pendingAddQueue[0] ?? null,
    pendingExcludeIds: pendingAddQueue,
    initialAddMode,
    activePageNumber,
    setActivePageNumber,
    handleAssetUploaded,
    applyLayout,
    saveLayout,
    ...actions,
  };
}
