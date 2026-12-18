import {
  DocumentPrintConfig,
  SmartPaperLayout,
  StudioPrintRatesContract,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import { createDefaultConfig, UploadedDocInfo } from './document-print-workflow-helpers';
import type { UploadItem } from './photo-item-card';
import { deriveItemState, type DerivedItemState } from './storefront-item-state';

export {
  deriveItemState,
  resolveDocWorkflowKind,
  type DerivedApplicableSettings,
  type DerivedItemState,
} from './storefront-item-state';

export type StorefrontStage = 'upload' | 'configure' | 'preview' | 'order';

export interface DerivedStageStep {
  id: StorefrontStage;
  label: string;
  completed: boolean;
  enabled: boolean;
}

export interface DerivedWorkflowState {
  stage: StorefrontStage;
  stages: readonly DerivedStageStep[];
  itemStates: readonly DerivedItemState[];
  activeAssetId: string | null;
  activeItemState: DerivedItemState | null;
  incompleteAssetIds: readonly string[];
  nextIncompleteAssetId: string | null;
  isConfigureExpanded: boolean;
  allItemsComplete: boolean;
  hasUploading: boolean;
  hasPendingOrFailed: boolean;
  canOpenPreview: boolean;
  canOpenOrder: boolean;
  canContinueFromStage: boolean;
  nextActionLabel: string;
  backStage: StorefrontStage | null;
  canGoBack: boolean;
}

function resolveStageTransition(
  docsCount: number,
  requestedStage: StorefrontStage | null,
  canOpenPreview: boolean,
  canOpenOrder: boolean
): StorefrontStage {
  if (docsCount === 0 || requestedStage === 'upload') return 'upload';
  if (requestedStage === 'order' && canOpenOrder) return 'order';
  if (requestedStage === 'preview' && canOpenPreview) return 'preview';
  return 'configure';
}

export function deriveStorefrontWorkflowState(params: {
  items: readonly UploadItem[];
  docs: readonly UploadedDocInfo[];
  activeConfigs: readonly DocumentPrintConfig[];
  pageCounts: Record<string, number>;
  capabilities?: StudioPublicCapabilities;
  printRates?: StudioPrintRatesContract;
  smartPaperLayout?: SmartPaperLayout;
  requestedStage: StorefrontStage | null;
  requestedAssetId: string | null;
  configureExpanded?: boolean;
}): DerivedWorkflowState {
  const { items, docs, activeConfigs, pageCounts, capabilities, printRates, smartPaperLayout } =
    params;
  const hasUploading = items.some((i) => i.status === 'uploading' || i.status === 'pending');
  const hasPendingOrFailed = items.some((i) => i.status !== 'completed');
  const itemStates = docs.map((doc, idx) =>
    deriveItemState({
      doc,
      config: activeConfigs[idx] ?? createDefaultConfig(doc.assetId, capabilities, doc),
      pageCount: pageCounts[doc.assetId] ?? doc.pageCount ?? 1,
      capabilities,
      printRates,
      smartPaperLayout,
    })
  );
  const incompleteAssetIds = itemStates.filter((s) => !s.isComplete).map((s) => s.assetId);
  const allItemsComplete = docs.length > 0 && incompleteAssetIds.length === 0;
  const canOpenPreview = allItemsComplete && !hasUploading;
  const canOpenOrder = allItemsComplete && !hasUploading;
  const stage = resolveStageTransition(
    docs.length,
    params.requestedStage,
    canOpenPreview,
    canOpenOrder
  );
  const activeAssetId =
    params.requestedAssetId && docs.some((d) => d.assetId === params.requestedAssetId)
      ? params.requestedAssetId
      : (incompleteAssetIds[0] ?? docs[0]?.assetId ?? null);
  const activeItemState = itemStates.find((s) => s.assetId === activeAssetId) ?? null;
  const nextIncompleteAssetId =
    incompleteAssetIds.find((id) => id !== activeAssetId) ?? incompleteAssetIds[0] ?? null;
  const isConfigureExpanded = docs.length <= 1 ? true : (params.configureExpanded ?? true);

  let canContinueFromStage = false;
  let nextActionLabel = 'Continue';
  if (stage === 'upload') {
    nextActionLabel = docs.length > 0 ? 'Continue' : 'Choose Files';
    canContinueFromStage = docs.length > 0 && !hasUploading;
  } else if (stage === 'configure') {
    if (!isConfigureExpanded && docs.length > 1) {
      canContinueFromStage = !hasUploading && (incompleteAssetIds.length > 0 || canOpenPreview);
      nextActionLabel = incompleteAssetIds.length > 0 ? 'Continue' : 'Print Preview';
    } else {
      canContinueFromStage = Boolean(activeItemState?.isComplete) && !hasUploading;
      nextActionLabel =
        activeItemState?.isComplete && !nextIncompleteAssetId ? 'Print Preview' : 'Continue';
    }
  } else if (stage === 'preview') {
    canContinueFromStage = canOpenOrder;
  }

  const backStage: StorefrontStage | null =
    stage === 'order' ? 'preview' : stage === 'preview' ? 'configure' : null;
  const canGoBack =
    Boolean(backStage) || (stage === 'configure' && docs.length > 1 && isConfigureExpanded);
  const currentIdx = (['upload', 'configure', 'preview', 'order'] as const).indexOf(stage);
  const stages: DerivedStageStep[] = [
    { id: 'upload', label: 'Upload', completed: docs.length > 0 && currentIdx > 0, enabled: true },
    {
      id: 'configure',
      label: 'Configure',
      completed: allItemsComplete && currentIdx > 1,
      enabled: docs.length > 0,
    },
    {
      id: 'preview',
      label: 'Print Preview',
      completed: allItemsComplete && currentIdx > 2,
      enabled: canOpenPreview,
    },
    { id: 'order', label: 'Order', completed: false, enabled: canOpenOrder },
  ];
  return {
    stage,
    stages,
    itemStates,
    activeAssetId,
    activeItemState,
    incompleteAssetIds,
    nextIncompleteAssetId,
    isConfigureExpanded,
    allItemsComplete,
    hasUploading,
    hasPendingOrFailed,
    canOpenPreview,
    canOpenOrder,
    canContinueFromStage,
    nextActionLabel,
    backStage,
    canGoBack,
  };
}
