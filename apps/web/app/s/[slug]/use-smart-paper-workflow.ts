'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DocumentPrintConfig, SmartPaperLayout } from '@snapprint/contracts';
import { appendSmartPaperOutputGroups, validateSmartPaperLayout } from '@snapprint/domain';
import {
  readWorkflowDraft,
  type WorkflowDraftScope,
  writeWorkflowDraft,
} from '../../../src/storefront-draft-storage';
import * as h from './smart-paper-workflow-actions';
import type { UploadedDocInfo, WorkflowFeedback } from './document-print-workflow-helpers';
import type { LayoutOrientationUpdate } from './storefront-document-actions';

export function useSmartPaperWorkflow(
  activeConfigs: DocumentPrintConfig[],
  pageCounts: Record<string, number>,
  setFeedback: (fb: WorkflowFeedback | null) => void,
  onSyncLayoutConfigs?: (
    layout: SmartPaperLayout,
    orientationUpdate?: LayoutOrientationUpdate
  ) => void,
  draftScope?: WorkflowDraftScope,
  docs?: UploadedDocInfo[]
) {
  const [previewAssetId, setPreviewAssetId] = useState<string | null>(null);
  const [editor, setEditor] = useState<h.EditorTarget | null>(null);
  const [additions, setAdditions] = useState<h.EditorAddition[]>([]);
  const [layoutSel, setLayoutSel] = useState(() => readWorkflowDraft(draftScope));
  const refs = useRef({
    scope: draftScope,
    prevScope: draftScope ? `${draftScope.slug}:${draftScope.sessionId}` : '',
    hadDocs: Boolean(draftScope?.hasDocs),
    editor,
    picker: null as { upload: h.LayoutUpload; onCancel: () => void } | null,
    upload: null as ((imageOnly?: boolean) => void) | null,
  });
  refs.current.scope = draftScope;
  refs.current.editor = editor;
  const workflowKinds = useMemo(() => h.buildWorkflowKindMap(docs), [docs]);
  const scopeKey = draftScope
    ? `${draftScope.slug}:${draftScope.sessionId}:${draftScope.hasDocs}`
    : '';

  useEffect(() => {
    h.runSmartPaperReconcile({
      refs,
      layoutSel,
      activeConfigs,
      pageCounts,
      workflowKinds,
      paused: Boolean(editor),
      setLayoutSel,
      setFeedback,
    });
  }, [scopeKey, layoutSel, editor, activeConfigs, pageCounts, workflowKinds, setFeedback]);

  const closeEditor = () => {
    refs.current.editor = null;
    refs.current.picker = null;
    setAdditions([]);
    setEditor(null);
  };
  const addPhoto = useCallback((assetId: string, spec?: h.LayoutPrintSpec) => {
    setAdditions((current) =>
      current.some((entry) => entry.assetId === assetId) ? current : [...current, { assetId, spec }]
    );
  }, []);
  const handleAssetUploaded = useCallback(
    (assetId: string, isImage = true, upload?: h.LayoutUpload) => {
      if (isImage && upload && upload.target === refs.current.editor) {
        addPhoto(assetId, upload.spec);
      } else if (!refs.current.editor) {
        setPreviewAssetId((current) => current ?? assetId);
      }
    },
    [addPhoto]
  );
  const saveLayout = (layout: SmartPaperLayout, orientationUpdate?: LayoutOrientationUpdate) => {
    onSyncLayoutConfigs?.(layout, orientationUpdate);
    const next = { layout };
    setLayoutSel(next);
    writeWorkflowDraft(refs.current.scope, next);
  };
  const smartPaperLayout = layoutSel?.layout.sources.every(({ assetId }) =>
    activeConfigs.some((config) => config.assetId === assetId)
  )
    ? layoutSel.layout
    : undefined;
  const editorInitialLayout = smartPaperLayout?.sources.some(
    ({ assetId }) => assetId === editor?.assetId
  )
    ? smartPaperLayout
    : undefined;

  return {
    previewAssetId,
    setPreviewAssetId,
    editor,
    additions,
    smartPaperLayout,
    editorInitialLayout,
    openEditor: (assetId: string) => {
      const target = { assetId };
      refs.current.editor = target;
      setPreviewAssetId(null);
      setEditor(target);
    },
    closeEditor,
    addPhoto,
    handleAssetUploaded,
    saveLayout,
    applyLayout: (layout: SmartPaperLayout) => {
      const next =
        smartPaperLayout && editor && !editorInitialLayout
          ? appendSmartPaperOutputGroups(smartPaperLayout, layout)
          : layout;
      const validation = validateSmartPaperLayout(
        next,
        new Map(Object.entries(pageCounts)),
        workflowKinds
      );
      if (!validation.valid) return validation.errors[0]?.message;
      closeEditor();
      saveLayout(validation.layout);
      return undefined;
    },
    uploadPhoto: (spec: h.LayoutPrintSpec | undefined, onCancel: () => void) => {
      if (!editor) return;
      refs.current.picker = { upload: { target: editor, spec }, onCancel };
      refs.current.upload?.(true);
    },
    getPreparedUpload: () => refs.current.picker?.upload,
    finishPicker: (selected: boolean) => {
      if (!selected) refs.current.picker?.onCancel();
      refs.current.picker = null;
    },
    registerUploadTrigger: (fn: (imageOnly?: boolean) => void) => {
      refs.current.upload = fn;
    },
    resetSmartPaper: () => {
      closeEditor();
      setPreviewAssetId(null);
      setLayoutSel(null);
      writeWorkflowDraft(refs.current.scope, null);
    },
  };
}
