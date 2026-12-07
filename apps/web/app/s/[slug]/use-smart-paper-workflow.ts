'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DocumentPrintConfig, OrderRecord, SmartPaperLayout } from '@snapprint/contracts';
import * as customerStore from '../../../src/customer-client';
import { WorkflowFeedback } from './document-print-workflow-helpers';

export function useSmartPaperWorkflow(
  activeConfigs: DocumentPrintConfig[],
  pageCounts: Record<string, number>,
  setFeedback: (fb: WorkflowFeedback | null) => void
) {
  const [previewAssetId, setPreviewAssetId] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [layoutSelection, setLayoutSelection] = useState<{
    key: string;
    layout: SmartPaperLayout;
  } | null>(null);
  const uploadTriggerRef = useRef<(() => void) | null>(null);

  const selectionKey = useMemo(
    () => `${JSON.stringify(activeConfigs)}:${JSON.stringify(pageCounts)}`,
    [activeConfigs, pageCounts]
  );

  useEffect(() => {
    if (layoutSelection && layoutSelection.key !== selectionKey) {
      setLayoutSelection(null);
      setFeedback({
        kind: 'success',
        message: 'Print settings or documents changed; custom page layout was cleared.',
      });
    }
  }, [layoutSelection, selectionKey, setFeedback]);

  const smartPaperLayout =
    layoutSelection?.key === selectionKey ? layoutSelection.layout : undefined;

  const handleAssetUploaded = useCallback((assetId: string) => {
    setPreviewAssetId((current) => current ?? assetId);
  }, []);

  const applyLayout = useCallback(
    (layout: SmartPaperLayout) => {
      setLayoutSelection({ key: selectionKey, layout });
      setEditorOpen(false);
    },
    [selectionKey]
  );

  const clearLayout = useCallback(() => {
    setLayoutSelection(null);
    setEditorOpen(false);
  }, []);

  return {
    previewAssetId,
    setPreviewAssetId,
    editorOpen,
    setEditorOpen,
    smartPaperLayout,
    handleAssetUploaded,
    applyLayout,
    clearLayout,
    registerUploadTrigger: useCallback((fn: () => void) => {
      uploadTriggerRef.current = fn;
    }, []),
    triggerUpload: useCallback(() => {
      uploadTriggerRef.current?.();
    }, []),
    resetSmartPaper: useCallback(() => {
      setPreviewAssetId(null);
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
      } else {
        closeRef.current();
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [dirtyRef, closeRef, onPromptExit]);
}

export function useRestoreActiveOrder(
  slug: string,
  sessionId: string,
  token: string,
  isNewSession: boolean,
  setSubmittedOrder: (order: OrderRecord | null) => void
) {
  useEffect(() => {
    if (isNewSession) {
      customerStore.clearStoredCustomerActiveOrder(slug);
      setSubmittedOrder(null);
      return;
    }
    const ord = customerStore.getStoredCustomerActiveOrder(slug);
    if (ord && ord.status !== 'completed' && ord.status !== 'cancelled') setSubmittedOrder(ord);
    customerStore.getValidStoredCustomerActiveOrder(slug, sessionId, token).then(setSubmittedOrder);
  }, [slug, sessionId, token, isNewSession, setSubmittedOrder]);
}
