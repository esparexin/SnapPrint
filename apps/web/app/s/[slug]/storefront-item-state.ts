import {
  DocumentPrintConfig,
  SmartPaperLayout,
  StudioPrintRatesContract,
  StudioPublicCapabilities,
  UploadWorkflowKind,
} from '@snapprint/contracts';
import {
  calculateNUpPrintedFaceCount,
  classifyUploadWorkflow,
  isPdfDocument,
  normalizePagesPerSheet,
  parsePageRange,
  resolvePaperSizeCapabilityFlags,
  validateExplicitPageRange,
} from '@snapprint/domain';
import { resolveAvailablePaperSizes } from './document-options-helpers';
import type { UploadedDocInfo } from './document-print-workflow-helpers';

export interface DerivedApplicableSettings {
  showPageSelection: boolean;
  showPagesPerSheet: boolean;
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
  const parsedRange = isMultiPage ? parsePageRange(config.pageSelection, pageCount) : null;
  const effectiveSelectedPages = !isMultiPage
    ? 1
    : parsedRange?.valid
      ? parsedRange.pages.length
      : pageCount;
  const pagesPerSheet = normalizePagesPerSheet(config.pagesPerSheet);
  const printedFaces = calculateNUpPrintedFaceCount(effectiveSelectedPages, pagesPerSheet);
  const isPdf = isPdfDocument(doc.filename, doc.mimeType);
  const showPagesPerSheet =
    isPdf && pageCount > 1 && effectiveSelectedPages >= 2 && !isSmartPaperMember;
  const showSides = !isSinglePage && printedFaces > 1 && activeModeDuplex;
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
      showPagesPerSheet,
      showColor: flags.isBwSupported && flags.isColorSupported,
      showPaperSize: availableSizes.length > 1,
      showOrientation: !isSmartPaperMember,
      showScaling,
      showSides,
      hasMoreOptions: showScaling,
    },
  };
}
