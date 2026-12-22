import type { CSSProperties } from 'react';
import {
  DocumentPrintConfig,
  PaperSize,
  PaperSizeSchema,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import {
  isDocumentExpired,
  isSupportedPrintDocument,
  validateExplicitPageRange,
} from '@snapprint/domain';
import { UploadItem } from './photo-item-card';

export * from './document-upload-helpers';
export * from './smart-paper-workflow-actions';

export interface UploadedDocInfo {
  assetId: string;
  filename: string;
  pageCount: number;
  previewUrl?: string;
  mimeType?: string;
  widthPx?: number;
  heightPx?: number;
  hasReliablePhysicalSize?: boolean;
  physicalWidthMm?: number;
  physicalHeightMm?: number;
}

export function formatPageSelectionDisplay(value: string): string {
  return value === 'all' ? 'All' : value;
}

export function normalizePageSelectionInput(value: string): string {
  return value.trim().toLowerCase() === 'all' ? 'all' : value;
}

export const createDefaultConfig = (
  assetId: string,
  capabilities?: StudioPublicCapabilities,
  doc?: Pick<UploadedDocInfo, 'filename' | 'mimeType' | 'pageCount'>
): DocumentPrintConfig => {
  void doc;
  const first = capabilities?.supportedPaperSizes?.find(
    (s) => PaperSizeSchema.safeParse(s).success
  );
  const paperSize = (first as PaperSize) || 'A4';
  const sizeCaps = capabilities?.paperSizeCapabilities?.[paperSize];
  const colorOnly = sizeCaps
    ? !sizeCaps.supportsBw && sizeCaps.supportsColor
    : capabilities?.supportsBlackAndWhite === false && capabilities?.supportsColor === true;
  return {
    assetId,
    paperSize,
    colorMode: colorOnly ? 'color' : 'black_and_white',
    sides: 'single_sided',
    orientation: 'portrait',
    scaling: 'fit_to_page',
    pageSelection: 'all',
    copies: 1,
  };
};

export function toCompletedDocs(items: UploadItem[]): UploadedDocInfo[] {
  return items
    .filter(
      (i) =>
        i.status === 'completed' &&
        Boolean(i.assetId) &&
        !isDocumentExpired({ expiresAt: i.expiresAt })
    )
    .map((i) => ({
      assetId: i.assetId!,
      filename: i.file.name,
      pageCount: i.pageCount || 1,
      previewUrl: i.previewUrl,
      mimeType: i.mimeType || i.file.type || undefined,
      widthPx: i.widthPx,
      heightPx: i.heightPx,
      hasReliablePhysicalSize: i.hasReliablePhysicalSize,
      physicalWidthMm: i.physicalWidthMm,
      physicalHeightMm: i.physicalHeightMm,
    }));
}

export function reconcileDocumentConfigs(
  docs: UploadedDocInfo[],
  prevConfigs: DocumentPrintConfig[],
  capabilities?: StudioPublicCapabilities
): DocumentPrintConfig[] {
  return docs.map((doc) => {
    const existing = prevConfigs.find((cfg) => cfg.assetId === doc.assetId);
    if (!existing) return createDefaultConfig(doc.assetId, capabilities, doc);
    const isMultiPage = isSupportedPrintDocument(doc.filename, doc.mimeType) && doc.pageCount > 1;
    if (typeof existing.pageSelection !== 'string') {
      return { ...existing, pageSelection: 'all' };
    }
    return !isMultiPage && !existing.pageSelection.trim()
      ? { ...existing, pageSelection: 'all' }
      : existing;
  });
}

export function resolvePreviewTarget(
  docs: UploadedDocInfo[],
  configs: DocumentPrintConfig[],
  assetId: string | null
): { doc: UploadedDocInfo; config: DocumentPrintConfig } | null {
  if (!assetId) return null;
  const doc = docs.find((d) => d.assetId === assetId);
  if (!doc) return null;
  const config =
    configs.find((c) => c.assetId === assetId) || createDefaultConfig(assetId, undefined, doc);
  return { doc, config };
}

export function getPageSelectionValidationError(
  configs: DocumentPrintConfig[],
  pageCounts?: Record<string, number>
): string | null {
  for (const c of configs) {
    const res = validateExplicitPageRange(c.pageSelection, pageCounts?.[c.assetId]);
    if (!res.valid) return res.error || 'Select the pages you want to print.';
  }
  return null;
}

export const DISMISS_FEEDBACK_BTN_STYLE = {
  background: 'transparent',
  border: 'none',
  color: 'inherit',
  cursor: 'pointer',
  fontWeight: 700,
  minWidth: '44px',
  minHeight: '44px',
  margin: '-8px -8px -8px 0',
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  flexShrink: 0,
} as const;

export function summarizeUploadStatus(
  items: ReadonlyArray<{ status: string; file?: { name: string } }>,
  feedback: import('./document-upload-helpers').WorkflowFeedback | null
): { uploadingCount: number; activeFilename?: string; error: string | null } {
  const active = items.find((i) => i.status === 'uploading' || i.status === 'pending');
  return {
    uploadingCount: items.filter((i) => i.status === 'uploading' || i.status === 'pending').length,
    activeFilename: active?.file?.name,
    error: feedback?.kind === 'error' ? feedback.message : null,
  };
}

export function getFeedbackBannerStyle(
  kind: import('./document-upload-helpers').WorkflowFeedback['kind']
): CSSProperties {
  const ok = kind === 'success';
  return {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '10px',
    padding: '10px 14px',
    backgroundColor: ok ? '#f0fdf4' : '#fef2f2',
    border: `1px solid ${ok ? '#bbf7d0' : '#fecaca'}`,
    borderRadius: '8px',
    color: ok ? '#166534' : '#b91c1c',
    fontSize: '13px',
    marginBottom: '14px',
    fontWeight: 500,
    wordBreak: 'break-word',
    overflowWrap: 'anywhere',
    minWidth: 0,
    maxWidth: '100%',
  };
}
