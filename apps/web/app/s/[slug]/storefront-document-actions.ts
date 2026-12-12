import {
  CustomerSessionResponse,
  DocumentPrintConfig,
  SmartPaperLayout,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import {
  isSupportedSmartPaperImage,
  resolveEffectiveOrientation,
  resolveSmartPaperOutputGroups,
} from '@snapprint/domain';
import { saveDraftConfigs } from '../../../src/storefront-draft-storage';
import * as docHelpers from './document-print-workflow-helpers';
import { UploadItem } from './photo-item-card';

const activeUploads = new Set<string>();
export async function performUploadAction(params: {
  slug: string;
  sessionId: string;
  token: string;
  item: UploadItem;
  startEpoch: number;
  getEpoch: () => number;
  onSessionCreated?: (session: CustomerSessionResponse) => void;
  patchItem: (id: string, p: Partial<UploadItem>) => void;
  setFeedback: (fb: docHelpers.WorkflowFeedback | null) => void;
  onAssetUploaded?: (assetId: string, isImage: boolean) => void;
}): Promise<void> {
  const {
    slug,
    sessionId,
    token,
    item,
    startEpoch,
    getEpoch,
    onSessionCreated,
    patchItem,
    setFeedback,
    onAssetUploaded,
  } = params;
  if (activeUploads.has(item.id)) return;
  activeUploads.add(item.id);
  const abort = new AbortController();
  const safePatch = (p: Partial<UploadItem>) => {
    if (startEpoch === getEpoch()) patchItem(item.id, p);
  };
  try {
    safePatch({ status: 'uploading', abortController: abort, error: undefined, uploadProgress: 0 });
    const asset = await docHelpers.uploadDocumentWithSession(
      slug,
      sessionId,
      token,
      item.file,
      item.id,
      abort.signal,
      onSessionCreated,
      (uploadProgress) => safePatch({ uploadProgress })
    );
    if (startEpoch !== getEpoch() || abort.signal.aborted) return;
    safePatch(docHelpers.makeCompletedUploadPatch(asset));
    setFeedback({ kind: 'success', message: `Uploaded "${item.file.name}" successfully.` });
    const isImage = isSupportedSmartPaperImage(asset.originalFilename, asset.mimeType);
    onAssetUploaded?.(asset.assetId, isImage);
  } catch (err) {
    if (startEpoch !== getEpoch()) return;
    const message = err instanceof Error ? err.message : 'Upload failed';
    safePatch({ status: 'failed', error: message });
    if ((err as { code?: string } | null)?.code === 'UPLOAD_ABORTED') return;
    setFeedback({ kind: 'error', message: `Failed to upload "${item.file.name}": ${message}` });
  } finally {
    activeUploads.delete(item.id);
  }
}

export function persistUpdatedConfigList(
  slug: string,
  sessionId: string,
  docs: docHelpers.UploadedDocInfo[],
  prev: Parameters<typeof docHelpers.reconcileDocumentConfigs>[1],
  assetId: string,
  updated: Parameters<typeof docHelpers.reconcileDocumentConfigs>[1][number],
  capabilities?: StudioPublicCapabilities
) {
  const next = docHelpers
    .reconcileDocumentConfigs(docs, prev, capabilities)
    .map((c) => (c.assetId === assetId ? updated : c));
  saveDraftConfigs(slug, sessionId, next);
  return next;
}

export async function removeDocumentAssetAction(params: {
  slug: string;
  sessionId: string;
  token: string;
  item: UploadItem;
  lock: string;
  removingSet: Set<string>;
  setRemovingKeys: (fn: (prev: string[]) => string[]) => void;
  setItems: (fn: (prev: UploadItem[]) => UploadItem[]) => void;
  setConfigs: (
    fn: (
      prev: Parameters<typeof docHelpers.reconcileDocumentConfigs>[1]
    ) => Parameters<typeof docHelpers.reconcileDocumentConfigs>[1]
  ) => void;
  setFeedback: (fb: docHelpers.WorkflowFeedback | null) => void;
}): Promise<void> {
  const { slug, sessionId, token, item, lock, removingSet } = params;
  removingSet.add(lock);
  params.setRemovingKeys((prev) => [...prev, lock]);
  params.setFeedback(null);
  try {
    await docHelpers.deleteDocumentAsset(slug, sessionId, token, item);
    params.setFeedback({ kind: 'success', message: `Deleted "${item.file.name}" successfully.` });
    params.setItems((prev) => prev.filter((i) => i.id !== item.id));
    if (item.assetId) {
      params.setConfigs((prev) => {
        const next = prev.filter((c) => c.assetId !== item.assetId);
        saveDraftConfigs(slug, sessionId, next);
        return next;
      });
    }
  } catch (err) {
    params.setFeedback({
      kind: 'error',
      message: err instanceof Error ? err.message : 'Delete failed',
    });
  } finally {
    removingSet.delete(lock);
    params.setRemovingKeys((prev) => prev.filter((k) => k !== lock));
  }
}

export function queueSelectedDocumentFiles(
  files: File[],
  itemsCount: number,
  setFeedback: (fb: docHelpers.WorkflowFeedback | null) => void,
  setItems: (fn: (prev: UploadItem[]) => UploadItem[]) => void,
  uploadFile: (item: UploadItem) => void,
  imageOnly = false
): number {
  setFeedback(null);
  const { queued, error } = docHelpers.validateAndQueueFiles(
    files,
    itemsCount,
    undefined,
    imageOnly
  );
  if (error) setFeedback({ kind: 'error', message: error });
  if (queued.length > 0) {
    setItems((prev) => [...prev, ...queued.map((q) => q.item)]);
    queued.forEach(({ item }) => uploadFile(item));
  }
  return queued.length;
}
export function cancelQueuedDocumentUpload(
  id: string,
  items: readonly UploadItem[],
  setItems: (fn: (prev: UploadItem[]) => UploadItem[]) => void
): void {
  items.find((i) => i.id === id)?.abortController?.abort();
  setItems((prev) =>
    prev.map((i) => (i.id === id ? { ...i, status: 'failed', error: 'Upload cancelled' } : i))
  );
}
export type LayoutOrientationUpdate = {
  assetIds: readonly string[];
  orientation: DocumentPrintConfig['orientation'];
};
export function buildSyncedLayoutConfigs(
  slug: string,
  sessionId: string,
  activeConfigs: readonly DocumentPrintConfig[],
  layout: SmartPaperLayout,
  eligibleAssetIds?: ReadonlySet<string>,
  orientationUpdate?: LayoutOrientationUpdate
): { nextConfigs: DocumentPrintConfig[]; detachedIds: string[] } {
  const sourceByAsset = new Map(layout.sources.map((s) => [s.assetId, s]));
  const groupByAsset = new Map(
    resolveSmartPaperOutputGroups(layout).flatMap((group) =>
      group.sourceAssetIds.map((assetId) => [assetId, group] as const)
    )
  );
  const detachedIds: string[] = [];
  const nextConfigs = activeConfigs.flatMap((config) => {
    const { assetId } = config;
    const source = sourceByAsset.get(assetId);
    const group = groupByAsset.get(assetId);
    if (source && group) {
      const { paperSize, colorMode, sides, paperWidthMm, paperHeightMm } = group;
      const paperOrientation =
        paperWidthMm === paperHeightMm
          ? config.orientation
          : resolveEffectiveOrientation('auto', paperWidthMm, paperHeightMm);
      return [
        {
          ...config,
          ...{ paperSize, colorMode, sides },
          orientation: orientationUpdate?.assetIds.includes(assetId)
            ? orientationUpdate.orientation
            : paperOrientation,
          copies: source.copies,
          pageSelection: source.pageSelection,
        },
      ];
    }
    if (eligibleAssetIds && !eligibleAssetIds.has(assetId)) return [config];
    detachedIds.push(assetId);
    return [];
  });
  saveDraftConfigs(slug, sessionId, nextConfigs);
  return { nextConfigs, detachedIds };
}
export function applyTargetSpecToConfigs(
  slug: string,
  sessionId: string,
  prev: readonly DocumentPrintConfig[],
  assetId: string,
  spec: Pick<DocumentPrintConfig, 'paperSize' | 'colorMode' | 'sides'>,
  capabilities?: StudioPublicCapabilities
): DocumentPrintConfig[] {
  const base =
    prev.find((c) => c.assetId === assetId) ??
    docHelpers.createDefaultConfig(assetId, capabilities);
  const updated: DocumentPrintConfig = { ...base, ...spec };
  const next = prev.some((c) => c.assetId === assetId)
    ? prev.map((c) => (c.assetId === assetId ? updated : c))
    : [...prev, updated];
  saveDraftConfigs(slug, sessionId, next);
  return next;
}
export function triggerAssetRemoval(params: {
  key: string;
  byAssetId: boolean;
  items: UploadItem[];
  slug: string;
  sessionId: string;
  token: string;
  removingSet: Set<string>;
  setRemovingKeys: (fn: (prev: string[]) => string[]) => void;
  setItems: (fn: (prev: UploadItem[]) => UploadItem[]) => void;
  setConfigs: (fn: (prev: DocumentPrintConfig[]) => DocumentPrintConfig[]) => void;
  setFeedback: (fb: docHelpers.WorkflowFeedback | null) => void;
}) {
  const { key, byAssetId, items, ...rest } = params;
  const item = items.find((i) => (byAssetId ? i.assetId === key : i.id === key));
  const lock = item?.assetId || item?.id;
  if (!item || !lock || rest.removingSet.has(lock)) return Promise.resolve();
  return removeDocumentAssetAction({ ...rest, item, lock });
}
