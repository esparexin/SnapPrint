'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AllowedMimeType,
  CustomerSessionResponse,
  DocumentPrintConfig,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import { loadDraftConfigs } from '../../../src/storefront-draft-storage';
import { useAutoDismiss } from '../../hooks/use-auto-dismiss';
import * as docHelpers from './document-print-workflow-helpers';
import { UploadItem } from './photo-item-card';
import {
  cancelQueuedDocumentUpload,
  performUploadAction,
  persistUpdatedConfigList,
  queueSelectedDocumentFiles,
  removeDocumentAssetAction,
} from './storefront-document-actions';
import {
  clearStorefrontDocumentDraft,
  runStorefrontSessionSyncEffect,
} from './storefront-session-sync';

export function useStorefrontDocuments(
  slug: string,
  sessionId: string,
  token: string,
  isNewSession = false,
  hasActiveOrder = false,
  onSessionCreated?: (session: CustomerSessionResponse) => void,
  capabilities?: StudioPublicCapabilities
) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const [configs, setConfigs] = useState<DocumentPrintConfig[]>(() =>
    loadDraftConfigs(slug, sessionId)
  );
  const [removingKeys, setRemovingKeys] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<docHelpers.WorkflowFeedback | null>(null);
  const removingRef = useRef<Set<string>>(new Set());
  const sessionEpochRef = useRef(0);
  const prevSessionRef = useRef(sessionId);
  const syncAbortRef = useRef<AbortController | null>(null);
  const activeOrderRef = useRef(hasActiveOrder);
  activeOrderRef.current = hasActiveOrder;
  const itemsRef = useRef(items);
  itemsRef.current = items;

  useAutoDismiss(feedback?.kind === 'success' ? feedback : null, () => setFeedback(null));

  useEffect(
    () =>
      runStorefrontSessionSyncEffect({
        slug,
        sessionId,
        token,
        isNewSession,
        hasActiveOrder,
        configsLength: configs.length,
        prevSessionRef,
        epochRef: sessionEpochRef,
        syncAbortRef,
        items: itemsRef.current,
        isActiveOrder: () => activeOrderRef.current,
        setItems,
        setConfigs,
        setFeedback,
      }),
    [slug, sessionId, token, isNewSession, hasActiveOrder]
  );

  const docs = useMemo(() => docHelpers.toCompletedDocs(items), [items]);
  const activeConfigs = useMemo(
    () => docHelpers.reconcileDocumentConfigs(docs, configs, capabilities),
    [docs, configs, capabilities]
  );

  const uploadFile = useCallback(
    (item: UploadItem, mimeType?: AllowedMimeType) =>
      performUploadAction({
        slug,
        sessionId,
        token,
        item,
        mimeType,
        startEpoch: sessionEpochRef.current,
        getEpoch: () => sessionEpochRef.current,
        onSessionCreated,
        patchItem: (id, p) =>
          setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...p } : i))),
        setFeedback,
      }),
    [slug, sessionId, token]
  );

  const removeDocument = (key: string, byAssetId: boolean) => {
    const item = items.find((i) => (byAssetId ? i.assetId === key : i.id === key));
    const lock = item?.assetId || item?.id;
    if (!item || !lock || removingRef.current.has(lock)) return Promise.resolve();
    return removeDocumentAssetAction({
      slug,
      sessionId,
      token,
      item,
      lock,
      removingSet: removingRef.current,
      setRemovingKeys,
      setItems,
      setConfigs,
      setFeedback,
    });
  };

  return {
    items,
    docs,
    activeConfigs,
    removingKeys,
    feedback,
    setFeedback,
    handleFilesSelected: (files: File[]) =>
      queueSelectedDocumentFiles(files, items.length, setFeedback, setItems, uploadFile),
    handleCancelUpload: (id: string) => cancelQueuedDocumentUpload(id, items, setItems),
    handleRetryUpload: (id: string) => {
      const item = items.find((i) => i.id === id);
      if (item) uploadFile(item);
    },
    handleDeleteItem: (id: string) => removeDocument(id, false),
    handleRemoveAsset: (assetId: string) => removeDocument(assetId, true),
    handleUpdateConfig: (assetId: string, updated: DocumentPrintConfig) =>
      setConfigs((prev) =>
        persistUpdatedConfigList(slug, sessionId, docs, prev, assetId, updated, capabilities)
      ),
    resetDocuments: () =>
      clearStorefrontDocumentDraft({
        slug,
        sessionId,
        epochRef: sessionEpochRef,
        syncAbortRef,
        items: itemsRef.current,
        setItems,
        setConfigs,
        setFeedback,
      }),
  };
}
