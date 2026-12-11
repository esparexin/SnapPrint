'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AllowedMimeType,
  CustomerSessionResponse,
  DocumentPrintConfig,
  SmartPaperLayout,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import { loadDraftConfigs } from '../../../src/storefront-draft-storage';
import { useAutoDismiss } from '../../hooks/use-auto-dismiss';
import * as docHelpers from './document-print-workflow-helpers';
import { UploadItem } from './photo-item-card';
import * as actions from './storefront-document-actions';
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
  onSessionCreated?: (s: CustomerSessionResponse) => void,
  capabilities?: StudioPublicCapabilities,
  onAssetUploaded?: (assetId: string) => void
) {
  const [items, setItems] = useState<UploadItem[]>([]);
  const [configs, setConfigs] = useState<DocumentPrintConfig[]>(() =>
    loadDraftConfigs(slug, sessionId)
  );
  const [detachedIds, setDetachedIds] = useState<Set<string>>(() => new Set());
  const [removingKeys, setRemovingKeys] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<docHelpers.WorkflowFeedback | null>(null);
  const removingRef = useRef<Set<string>>(new Set());
  const epochRef = useRef(0);
  const prevSessionRef = useRef(sessionId);
  const syncAbortRef = useRef<AbortController | null>(null);
  const activeOrderRef = useRef(hasActiveOrder);
  activeOrderRef.current = hasActiveOrder;
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const ctx = { slug, sessionId, token, setItems, setConfigs, setFeedback };
  useAutoDismiss(feedback?.kind === 'success' ? feedback : null, () => setFeedback(null));
  useEffect(
    () =>
      runStorefrontSessionSyncEffect({
        ...ctx,
        isNewSession,
        hasActiveOrder,
        configsLength: configs.length,
        prevSessionRef,
        epochRef,
        syncAbortRef,
        items: itemsRef.current,
        isActiveOrder: () => activeOrderRef.current,
      }),
    [slug, sessionId, token, isNewSession, hasActiveOrder]
  );

  const docs = useMemo(
    () => docHelpers.toCompletedDocs(items).filter((d) => !detachedIds.has(d.assetId)),
    [items, detachedIds]
  );
  const activeConfigs = useMemo(
    () => docHelpers.reconcileDocumentConfigs(docs, configs, capabilities),
    [docs, configs, capabilities]
  );
  const activeConfigsRef = useRef(activeConfigs);
  activeConfigsRef.current = activeConfigs;

  const uploadFile = useCallback(
    (item: UploadItem, mimeType?: AllowedMimeType) =>
      actions.performUploadAction({
        ...ctx,
        item,
        mimeType,
        startEpoch: epochRef.current,
        getEpoch: () => epochRef.current,
        onSessionCreated,
        onAssetUploaded,
        patchItem: (id, p) => setItems((v) => v.map((i) => (i.id === id ? { ...i, ...p } : i))),
      }),
    [slug, sessionId, token, onAssetUploaded]
  );
  const rm = (key: string, byAssetId: boolean) =>
    actions.triggerAssetRemoval({
      ...ctx,
      key,
      byAssetId,
      items,
      removingSet: removingRef.current,
      setRemovingKeys,
    });
  const handleUpdateConfig = (assetId: string, updated: DocumentPrintConfig) =>
    setConfigs((p) =>
      actions.persistUpdatedConfigList(slug, sessionId, docs, p, assetId, updated, capabilities)
    );
  const inheritAssetSpec = useCallback(
    (assetId: string, spec: Pick<DocumentPrintConfig, 'paperSize' | 'colorMode' | 'sides'>) =>
      setConfigs((p) =>
        actions.applyTargetSpecToConfigs(slug, sessionId, p, assetId, spec, capabilities)
      ),
    [slug, sessionId, capabilities]
  );
  const syncConfigsFromLayout = useCallback(
    (layout: SmartPaperLayout) => {
      const { nextConfigs, detachedIds: d } = actions.buildSyncedLayoutConfigs(
        slug,
        sessionId,
        activeConfigsRef.current,
        layout
      );
      if (d.length > 0) setDetachedIds((prev) => new Set([...prev, ...d]));
      setConfigs(nextConfigs);
      return nextConfigs;
    },
    [slug, sessionId]
  );
  return {
    items,
    docs,
    activeConfigs,
    removingKeys,
    feedback,
    setFeedback,
    handleUpdateConfig,
    inheritAssetSpec,
    syncConfigsFromLayout,
    resetDocuments: () => {
      clearStorefrontDocumentDraft({ ...ctx, epochRef, syncAbortRef, items });
      setDetachedIds(new Set());
    },
    handleFilesSelected: (f: File[]) =>
      actions.queueSelectedDocumentFiles(f, items.length, setFeedback, setItems, uploadFile),
    handleCancelUpload: (id: string) => actions.cancelQueuedDocumentUpload(id, items, setItems),
    handleRetryUpload: (id: string) => {
      const it = items.find((i) => i.id === id);
      if (it) uploadFile(it);
    },
    handleDeleteItem: (id: string) => rm(id, false),
    handleRemoveAsset: (assetId: string) => rm(assetId, true),
  };
}
