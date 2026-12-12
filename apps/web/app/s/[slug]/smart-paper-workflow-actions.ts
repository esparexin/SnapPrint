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

export type LayoutPrintSpec = Pick<DocumentPrintConfig, 'paperSize' | 'colorMode' | 'sides'>;
export type EditorTarget = { assetId: string };
export type LayoutUpload = { target: EditorTarget; spec?: LayoutPrintSpec };
export type EditorAddition = { assetId: string; spec?: LayoutPrintSpec };

export function collectSmartPaperEditorDocs(
  docs: UploadedDocInfo[],
  configs: DocumentPrintConfig[],
  pageCounts: Record<string, number>,
  target: EditorTarget,
  initialLayout: SmartPaperLayout | undefined,
  confirmedLayout: SmartPaperLayout | undefined,
  additions: readonly EditorAddition[]
) {
  const selected = new Map(additions.map(({ assetId, spec }) => [assetId, spec]));
  selected.set(target.assetId, undefined);
  for (const { assetId } of initialLayout?.sources ?? []) selected.set(assetId, undefined);
  const confirmed = new Set(confirmedLayout?.sources.map(({ assetId }) => assetId));
  const images = docs.filter((doc) => isSupportedSmartPaperImage(doc.filename, doc.mimeType));
  return {
    docs: images.filter(({ assetId }) => selected.has(assetId)),
    availablePhotos: images.filter(
      ({ assetId }) => !selected.has(assetId) && !confirmed.has(assetId)
    ),
    configs: configs
      .filter(({ assetId }) => selected.has(assetId))
      .map((config) => ({ ...config, ...selected.get(config.assetId) })),
    pageCounts,
  };
}

export function runSmartPaperReconcile(p: {
  refs: { current: { scope?: WorkflowDraftScope; prevScope: string; hadDocs: boolean } };
  layoutSel: { layout: SmartPaperLayout } | null;
  activeConfigs: ReadonlyArray<{ assetId: string }>;
  pageCounts: Record<string, number>;
  workflowKinds?: ReadonlyMap<string, UploadWorkflowKind>;
  paused: boolean;
  setLayoutSel: (v: { layout: SmartPaperLayout } | null) => void;
  setFeedback: (fb: WorkflowFeedback | null) => void;
}) {
  const { setFeedback, ...rest } = p;
  reconcileWorkflowDraft({
    ...rest,
    onCleared: () =>
      setFeedback({
        kind: 'success',
        message: 'The selected images changed and the saved layout was cleared.',
      }),
  });
}

export function buildWorkflowKindMap(docs?: ReadonlyArray<UploadedDocInfo>) {
  if (!docs) return undefined;
  return new Map(
    docs.map((d) => [d.assetId, classifyUploadWorkflow(d.filename, d.mimeType) ?? 'document'])
  );
}
