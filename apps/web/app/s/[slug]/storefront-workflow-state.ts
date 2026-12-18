import {
  DocumentPrintConfig,
  SmartPaperLayout,
  StudioPrintRatesContract,
  StudioPublicCapabilities,
  UploadWorkflowKind,
} from '@snapprint/contracts';
import {
  classifyUploadWorkflow,
  resolvePaperSizeCapabilityFlags,
  validateExplicitPageRange,
} from '@snapprint/domain';
import { resolveAvailablePaperSizes } from './document-options-helpers';
import { createDefaultConfig, UploadedDocInfo } from './document-print-workflow-helpers';
import type { UploadItem } from './photo-item-card';

export type StorefrontStage = 'upload' | 'configure' | 'preview' | 'order';

export interface DerivedApplicableSettings {
  showPageSelection: boolean;
  showColor: boolean;
  showPaperSize: boolean;
  showOrientation: boolean;
  showScaling: boolean;
  showSides: boolean;
  hasMoreOptions: boolean;
}

export interface DerivedItemState {
  assetId: string;
  kind: UploadWorkflowKind;
  isMultiPage: boolean;
  isSmartPaperMember: boolean;
  pageSelectionValid: boolean;
  pageSelectionError: string | null;
  hasSupportedPaperSize: boolean;
  isComplete: boolean;
  statusLabel: string;
  applicableSettings: DerivedApplicableSettings;
}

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
  allItemsComplete: boolean;
  hasUploading: boolean;
  hasPendingOrFailed: boolean;
  canOpenPreview: boolean;
  canOpenOrder: boolean;
  canContinueFromStage: boolean;
  nextActionLabel: string;
  backStage: StorefrontStage | null;
}

export function resolveDocWorkflowKind(
  doc: Pick<UploadedDocInfo, 'filename' | 'mimeType'>
): UploadWorkflowKind {
  return classifyUploadWorkflow(doc.filename, doc.mimeType) ?? 'document';
}

export function deriveItemState(params: {
  doc: UploadedDocInfo;
  config: DocumentPrintConfig;
  pageCount: number;
  capabilities?: StudioPublicCapabilities;
  printRates?: StudioPrintRatesContract;
  smartPaperLayout?: SmartPaperLayout;
}): DerivedItemState {
  const { doc, config, pageCount, capabilities, printRates, smartPaperLayout } = params;
  const kind = resolveDocWorkflowKind(doc);
  const isMultiPage = kind === 'document' && pageCount > 1;
  const isSmartPaperMember = Boolean(
    smartPaperLayout?.sources.some((source) => source.assetId === doc.assetId)
  );
  const availableSizes = resolveAvailablePaperSizes(capabilities, printRates);
  const hasSupportedPaperSize = availableSizes.length > 0;
  const effectiveSize = availableSizes.includes(config.paperSize)
    ? config.paperSize
    : availableSizes[0];
  const flags = resolvePaperSizeCapabilityFlags(effectiveSize, capabilities, printRates);
  const isSinglePage = !isMultiPage && !isSmartPaperMember;
  const activeModeDuplex =
    config.colorMode === 'color' ? flags.isColorDuplexSupported : flags.isBwDuplexSupported;
  const pageCheck = isMultiPage ? validateExplicitPageRange(config.pageSelection, pageCount) : null;
  const pageSelectionValid = pageCheck ? pageCheck.valid : true;
  const pageSelectionError =
    pageCheck && !pageCheck.valid
      ? (pageCheck.error ?? 'Select the pages you want to print.')
      : null;
  const showScaling = Boolean(capabilities?.supportsAdvancedScaling && !isSmartPaperMember);
  const showSides = !isSinglePage && activeModeDuplex;
  const isComplete = pageSelectionValid && hasSupportedPaperSize;
  const statusLabel = !hasSupportedPaperSize
    ? 'Unavailable'
    : !pageSelectionValid
      ? 'Select pages'
      : isSmartPaperMember
        ? 'Custom layout'
        : 'Ready';

  return {
    assetId: doc.assetId,
    kind,
    isMultiPage,
    isSmartPaperMember,
    pageSelectionValid,
    pageSelectionError,
    hasSupportedPaperSize,
    isComplete,
    statusLabel,
    applicableSettings: {
      showPageSelection: isMultiPage,
      showColor: flags.isBwSupported && flags.isColorSupported,
      showPaperSize: availableSizes.length > 1,
      showOrientation: !isSmartPaperMember,
      showScaling,
      showSides,
      hasMoreOptions: showScaling,
    },
  };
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

  let canContinueFromStage = false;
  let nextActionLabel = 'Continue';
  if (stage === 'upload') {
    nextActionLabel = docs.length > 0 ? 'Continue' : 'Choose Files';
    canContinueFromStage = docs.length > 0 && !hasUploading;
  } else if (stage === 'configure') {
    canContinueFromStage = Boolean(activeItemState?.isComplete) && !hasUploading;
    nextActionLabel =
      activeItemState?.isComplete && !nextIncompleteAssetId ? 'Preview' : 'Continue';
  } else if (stage === 'preview') {
    canContinueFromStage = canOpenOrder;
  }

  const backStage: StorefrontStage | null =
    stage === 'order'
      ? 'preview'
      : stage === 'preview'
        ? 'configure'
        : stage === 'configure'
          ? 'upload'
          : null;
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
      label: 'Preview',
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
    allItemsComplete,
    hasUploading,
    hasPendingOrFailed,
    canOpenPreview,
    canOpenOrder,
    canContinueFromStage,
    nextActionLabel,
    backStage,
  };
}
