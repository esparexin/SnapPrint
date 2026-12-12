import { DocumentPrintConfig } from '@snapprint/contracts';
import {
  closeSessionPreviewCache,
  openSessionPreviewCache,
} from '../../../src/session-preview-cache';
import { getStoredCustomerActiveOrder } from '../../../src/customer-client';
import * as actions from './storefront-document-actions';
import { clearStoredDraftState, loadDraftConfigs } from '../../../src/storefront-draft-storage';
import * as docHelpers from './document-print-workflow-helpers';
import { UploadItem } from './photo-item-card';

export function startSessionSyncIfEligible(params: {
  slug: string;
  sessionId: string;
  token: string;
  isNewSession: boolean;
  hasActiveOrder: boolean;
  epoch: number;
  signal: AbortSignal;
  getEpoch: () => number;
  isActiveOrder: () => boolean;
  onItemsLoaded: (items: UploadItem[]) => void;
}): void {
  const {
    slug,
    sessionId,
    token,
    isNewSession,
    hasActiveOrder,
    epoch,
    signal,
    getEpoch,
    isActiveOrder,
  } = params;
  if (
    !sessionId ||
    !token ||
    isNewSession ||
    hasActiveOrder ||
    getStoredCustomerActiveOrder(slug)
  ) {
    return;
  }
  docHelpers.syncSessionPhotos(
    slug,
    sessionId,
    token,
    (loaded) => {
      if (
        !signal.aborted &&
        epoch === getEpoch() &&
        !isActiveOrder() &&
        !getStoredCustomerActiveOrder(slug)
      ) {
        params.onItemsLoaded(loaded);
      }
    },
    signal
  );
}

export function buildDocumentPageCounts(
  docs: readonly docHelpers.UploadedDocInfo[]
): Record<string, number> {
  return Object.fromEntries(docs.map((d) => [d.assetId, d.pageCount]));
}

export function createStorefrontDocumentHandlers(p: {
  slug: string;
  sessionId: string;
  epochRef: { current: number };
  syncAbortRef: { current: AbortController | null };
  items: UploadItem[];
  setItems: (fn: (prev: UploadItem[]) => UploadItem[]) => void;
  setConfigs: (configs: DocumentPrintConfig[]) => void;
  setFeedback: (fb: docHelpers.WorkflowFeedback | null) => void;
  uploadFile: (item: UploadItem) => void;
  rm: (key: string, byAssetId: boolean) => Promise<void>;
}) {
  return {
    resetDocuments: () => {
      clearStorefrontDocumentDraft({ ...p, setItems: (v) => p.setItems(() => v) });
    },
    handleFilesSelected: (
      f: File[],
      imageOnly = false,
      layoutUpload?: UploadItem['layoutUpload']
    ) =>
      actions.queueSelectedDocumentFiles(
        f,
        p.items.length,
        p.setFeedback,
        p.setItems,
        p.uploadFile,
        imageOnly,
        layoutUpload
      ),
    handleCancelUpload: (id: string) => actions.cancelQueuedDocumentUpload(id, p.items, p.setItems),
    handleRetryUpload: (id: string) => {
      const it = p.items.find((i) => i.id === id);
      if (it) p.uploadFile(it);
    },
    handleDeleteItem: (id: string) => p.rm(id, false),
    handleRemoveAsset: (assetId: string) => p.rm(assetId, true),
  };
}

export function clearStorefrontDocumentDraft(params: {
  slug: string;
  sessionId: string;
  epochRef: { current: number };
  syncAbortRef: { current: AbortController | null };
  items: readonly UploadItem[];
  setItems: (items: UploadItem[]) => void;
  setConfigs: (configs: Parameters<typeof docHelpers.reconcileDocumentConfigs>[1]) => void;
  setFeedback: (fb: docHelpers.WorkflowFeedback | null) => void;
}): void {
  params.epochRef.current += 1;
  params.syncAbortRef.current?.abort();
  docHelpers.abortAndRevokeItems(params.items);
  clearStoredDraftState(params.slug, params.sessionId);
  params.setItems([]);
  params.setConfigs([]);
  params.setFeedback(null);
}

export function runStorefrontSessionSyncEffect(params: {
  slug: string;
  sessionId: string;
  token: string;
  isNewSession: boolean;
  hasActiveOrder: boolean;
  configsLength: number;
  prevSessionRef: { current: string };
  epochRef: { current: number };
  syncAbortRef: { current: AbortController | null };
  items: readonly UploadItem[];
  isActiveOrder: () => boolean;
  setItems: (items: UploadItem[]) => void;
  setConfigs: (configs: Parameters<typeof docHelpers.reconcileDocumentConfigs>[1]) => void;
  setFeedback: (fb: docHelpers.WorkflowFeedback | null) => void;
}): () => void {
  let mounted = true;
  openSessionPreviewCache(params.slug, params.sessionId, params.token);
  if (params.prevSessionRef.current && params.prevSessionRef.current !== params.sessionId) {
    params.epochRef.current += 1;
    params.syncAbortRef.current?.abort();
    docHelpers.abortAndRevokeItems(params.items);
    params.setItems([]);
    params.setConfigs(params.sessionId ? loadDraftConfigs(params.slug, params.sessionId) : []);
    params.setFeedback(null);
  } else if (params.sessionId && params.configsLength === 0) {
    const saved = loadDraftConfigs(params.slug, params.sessionId);
    if (saved.length > 0) params.setConfigs(saved);
  }
  params.prevSessionRef.current = params.sessionId;
  const controller = new AbortController();
  params.syncAbortRef.current = controller;
  startSessionSyncIfEligible({
    slug: params.slug,
    sessionId: params.sessionId,
    token: params.token,
    isNewSession: params.isNewSession,
    hasActiveOrder: params.hasActiveOrder,
    epoch: params.epochRef.current,
    signal: controller.signal,
    getEpoch: () => params.epochRef.current,
    isActiveOrder: params.isActiveOrder,
    onItemsLoaded: (loaded) => mounted && params.setItems(loaded),
  });
  return () => {
    mounted = false;
    closeSessionPreviewCache(params.slug, params.sessionId, params.token);
    controller.abort();
  };
}
