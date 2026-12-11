import type React from 'react';
import type {
  DocumentPrintConfig,
  SmartPaperLayout,
  UploadWorkflowKind,
} from '@snapprint/contracts';
import { classifyUploadWorkflow, isSupportedSmartPaperImage } from '@snapprint/domain';
import {
  reconcileWorkflowDraft,
  type WorkflowDraftScope,
} from '../../../src/storefront-draft-storage';
import type { UploadedDocInfo, WorkflowFeedback } from './document-print-workflow-helpers';

type Spec = Pick<DocumentPrintConfig, 'paperSize' | 'colorMode' | 'sides'>;

export function createWorkflowRefs<
  TLayout,
  TScope extends { slug: string; sessionId: string; hasDocs: boolean },
>(editorOpen: boolean, layoutSel: TLayout, draftScope?: TScope) {
  return {
    editorOpen,
    layoutSel,
    scope: draftScope,
    prevScope: draftScope ? `${draftScope.slug}:${draftScope.sessionId}` : '',
    hadDocs: Boolean(draftScope?.hasDocs),
    added: new Set<string>(),
    pendingQueue: [] as string[],
    cancelling: new Set<string>(),
    spec: null as Spec | null,
    onCancel: null as (() => void) | null,
    upload: null as ((imageOnly?: boolean) => void) | null,
  };
}

export function syncWorkflowRefState<
  TLayout,
  TScope extends { slug: string; sessionId: string; hasDocs: boolean },
>(
  refs: { current: ReturnType<typeof createWorkflowRefs<TLayout, TScope>> },
  editorOpen: boolean,
  layoutSel: TLayout,
  draftScope: TScope | undefined,
  pendingAddQueue: string[],
  docs?: UploadedDocInfo[]
): string {
  refs.current.editorOpen = editorOpen;
  refs.current.layoutSel = layoutSel;
  refs.current.scope = draftScope;
  refs.current.pendingQueue = pendingAddQueue;
  if (docs) {
    const docIds = new Set(docs.map((d) => d.assetId));
    refs.current.cancelling.forEach((id) => !docIds.has(id) && refs.current.cancelling.delete(id));
  }
  return [...pendingAddQueue, ...refs.current.cancelling].join(',');
}

export function buildSmartPaperFilterState(
  activeConfigs: DocumentPrintConfig[],
  pageCounts: Record<string, number>,
  docs: UploadedDocInfo[] | undefined,
  excludeKey: string
) {
  const exclude = excludeKey ? new Set(excludeKey.split(',')) : undefined;
  return filterSmartPaperImageConfigs(activeConfigs, pageCounts, docs, exclude);
}

export function buildAppliedLayoutUpdate(
  layout: SmartPaperLayout,
  pendingQueue: readonly string[],
  activeConfigs: DocumentPrintConfig[],
  pageCounts: Record<string, number>,
  onSyncLayoutConfigs:
    | ((layout: SmartPaperLayout, excludeIds?: ReadonlySet<string>) => DocumentPrintConfig[])
    | undefined,
  buildSel: (
    layout: SmartPaperLayout,
    configs: readonly DocumentPrintConfig[],
    counts: Record<string, number>
  ) => { key: string; layout: SmartPaperLayout }
) {
  const pendingSet = new Set(pendingQueue);
  const next = onSyncLayoutConfigs ? onSyncLayoutConfigs(layout, pendingSet) : activeConfigs;
  return buildSel(layout, next, pageCounts);
}

export function runSmartPaperReconcile(p: {
  refs: { current: { scope?: WorkflowDraftScope; prevScope: string; hadDocs: boolean } };
  layoutSel: { key: string; layout: SmartPaperLayout } | null;
  selectionKey: string;
  activeConfigs: ReadonlyArray<{ assetId: string }>;
  pageCounts: Record<string, number>;
  workflowKinds?: ReadonlyMap<string, UploadWorkflowKind>;
  paused: boolean;
  setLayoutSel: (v: { key: string; layout: SmartPaperLayout } | null) => void;
  setFeedback: (fb: WorkflowFeedback | null) => void;
}) {
  const { setFeedback, ...rest } = p;
  reconcileWorkflowDraft({
    ...rest,
    onCleared: () =>
      setFeedback({
        kind: 'success',
        message: 'Print settings or photos changed; custom page layout was cleared.',
      }),
  });
}

export function buildWorkflowKindMap(docs?: ReadonlyArray<UploadedDocInfo>) {
  if (!docs) return undefined;
  return new Map(
    docs.map((d) => [d.assetId, classifyUploadWorkflow(d.filename, d.mimeType) ?? 'document'])
  );
}

export function getSmartPaperImageAssetIds(
  docs: readonly UploadedDocInfo[],
  excludeIds?: ReadonlySet<string>
): Set<string> {
  return new Set(
    docs
      .filter(
        (d) => isSupportedSmartPaperImage(d.filename, d.mimeType) && !excludeIds?.has(d.assetId)
      )
      .map((d) => d.assetId)
  );
}

export function filterSmartPaperImageConfigs(
  configs: DocumentPrintConfig[],
  pageCounts: Record<string, number>,
  docs?: UploadedDocInfo[],
  excludeIds?: ReadonlySet<string>
) {
  const ids = docs ? getSmartPaperImageAssetIds(docs, excludeIds) : null;
  const spConfigs = configs.filter((c) => (ids ? ids.has(c.assetId) : !excludeIds?.has(c.assetId)));
  const spPageCounts = Object.fromEntries(
    spConfigs.map((c) => [c.assetId, pageCounts[c.assetId] ?? 1])
  );
  return { spConfigs, spPageCounts };
}

export function resolveUploadedAssetAction(p: {
  refs: {
    current: {
      editorOpen: boolean;
      layoutSel: unknown;
      added: Set<string>;
      pendingQueue: string[];
      spec: Spec | null;
    };
  };
  assetId: string;
  isImage: boolean;
  onInheritUploadSpec?: (assetId: string, spec: Spec) => void;
  enqueuePendingAdd: (id: string) => void;
  setPreviewAssetId: (fn: (c: string | null) => string | null) => void;
}) {
  if (!p.isImage) {
    if (!p.refs.current.editorOpen && p.refs.current.pendingQueue.length === 0) {
      p.setPreviewAssetId((c) => c ?? p.assetId);
    }
    return;
  }
  if (p.refs.current.editorOpen) {
    p.refs.current.added.add(p.assetId);
    if (p.refs.current.spec) p.onInheritUploadSpec?.(p.assetId, p.refs.current.spec);
    p.refs.current.spec = null;
    return;
  }
  if (p.refs.current.layoutSel) {
    p.enqueuePendingAdd(p.assetId);
    return;
  }
  p.setPreviewAssetId((c) => c ?? p.assetId);
}

export function createSmartPaperStableActions(p: {
  refs: {
    current: {
      added: Set<string>;
      pendingQueue: string[];
      cancelling: Set<string>;
      spec: Spec | null;
      onCancel: (() => void) | null;
      upload: ((imageOnly?: boolean) => void) | null;
      scope?: { slug: string; sessionId: string; hasDocs: boolean };
    };
  };
  clearTransient: () => void;
  onRemoveAsset?: (assetId: string) => void;
  setInitialAddMode: (m: 'same_page' | 'different_page' | null) => void;
  setPendingAddQueue: React.Dispatch<React.SetStateAction<string[]>>;
  setEditorOpen: (open: boolean) => void;
  setPreviewAssetId: (id: string | null) => void;
  setActivePageNumber: (n: number) => void;
  clearLayout: (scope?: { slug: string; sessionId: string; hasDocs: boolean }) => void;
}) {
  return {
    closeEditor: () => {
      p.refs.current.added.forEach((id) => p.onRemoveAsset?.(id));
      p.clearTransient();
    },
    prepareInEditorUpload: (spec: Spec | undefined, onCancel: () => void) => {
      p.refs.current.spec = spec ?? null;
      p.refs.current.onCancel = onCancel;
    },
    notifyPickerCancelled: () => {
      p.refs.current.spec = null;
      p.refs.current.onCancel?.();
      p.refs.current.onCancel = null;
    },
    resolvePendingAdd: (mode: 'same_page' | 'different_page') => {
      const first = p.refs.current.pendingQueue[0];
      if (!first) return;
      p.refs.current.added.add(first);
      p.setPendingAddQueue((q) => q.filter((id) => id !== first));
      p.setInitialAddMode(mode);
      p.setEditorOpen(true);
    },
    cancelPendingAdd: () => {
      const first = p.refs.current.pendingQueue[0];
      if (!first) return;
      p.refs.current.added.delete(first);
      p.refs.current.cancelling.add(first);
      p.setPendingAddQueue((q) => q.filter((id) => id !== first));
      p.onRemoveAsset?.(first);
    },
    registerUploadTrigger: (fn: (imageOnly?: boolean) => void) => {
      p.refs.current.upload = fn;
    },
    triggerUpload: (imageOnly?: boolean) => p.refs.current.upload?.(imageOnly),
    resetSmartPaper: () => {
      p.clearTransient();
      p.refs.current.cancelling.clear();
      p.setPreviewAssetId(null);
      p.setPendingAddQueue([]);
      p.setActivePageNumber(1);
      p.clearLayout(p.refs.current.scope);
    },
  };
}
