'use client';

import React, { useRef, useState } from 'react';
import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  SmartPaperLayout,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import { isPdfDocument, isSupportedSmartPaperImage } from '@snapprint/domain';
import { PreviewPageMeta, PrintPreviewSurface } from '../../components/print-preview-surface';
import { SmartPaperPreviewSurface } from '../../components/smart-paper-preview-surface';
import { useCustomerDocumentPreview } from '../../hooks/use-customer-document-preview';
import { useDialog } from '../../hooks/use-dialog';
import { UploadedDocInfo } from './document-print-workflow-helpers';
import { DocumentPreviewFooter } from './document-preview-footer';
import { DocumentPreviewHeader } from './document-preview-header';

interface DocumentPreviewModalProps {
  slug: string;
  sessionId: string;
  token: string;
  filename: string;
  mimeType?: string;
  pageCount: number;
  config: DocumentPrintConfig;
  localPreviewUrl?: string;
  customPaperSizes?: readonly CustomPaperSizeSummary[];
  capabilities?: StudioPublicCapabilities;
  docPhysicalMeta?: {
    physicalWidthMm?: number;
    physicalHeightMm?: number;
    hasReliablePhysicalSize?: boolean;
  };
  smartPaperLayout?: SmartPaperLayout;
  docs?: UploadedDocInfo[];
  onClose: () => void;
  onAdjust?: () => void;
  onUpdateConfig?: (updated: DocumentPrintConfig) => void;
}

export function DocumentPreviewModal({
  slug,
  sessionId,
  token,
  filename,
  mimeType: propMimeType,
  pageCount,
  config,
  localPreviewUrl,
  customPaperSizes,
  capabilities,
  docPhysicalMeta,
  smartPaperLayout,
  docs,
  onClose,
  onAdjust,
  onUpdateConfig,
}: DocumentPreviewModalProps) {
  const { blob, blobUrl, mimeType, loading, error, retry } = useCustomerDocumentPreview(
    slug,
    sessionId,
    config.assetId,
    token,
    localPreviewUrl
  );
  const resolvedMimeType = mimeType ?? propMimeType;
  const canEditImage = isSupportedSmartPaperImage(filename, resolvedMimeType);
  const hasLayoutPreview = Boolean(
    smartPaperLayout &&
      docs &&
      canEditImage &&
      smartPaperLayout.placements.some((p) => p.assetId === config.assetId)
  );
  const { handleBackdropClick, swipeHandlers } = useDialog({
    isOpen: true,
    onClose,
    enableSwipeDown: true,
  });
  const [pageMeta, setPageMeta] = useState<PreviewPageMeta | null>(null);
  const jumpToPageRef = useRef<((nextIdx: number) => void) | null>(null);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="document-preview-title"
      className="dialog-overlay"
      onClick={handleBackdropClick}
    >
      <div className="dialog-content sf-preview-dialog" onClick={(e) => e.stopPropagation()}>
        <div {...swipeHandlers} className="dialog-drag-handle" aria-hidden="true" />
        <DocumentPreviewHeader
          filename={filename}
          hideOrientation={hasLayoutPreview}
          config={config}
          customPaperSizes={customPaperSizes}
          onClose={onClose}
        />
        {hasLayoutPreview && smartPaperLayout && docs ? (
          <SmartPaperPreviewSurface
            layout={smartPaperLayout}
            assetId={config.assetId}
            docs={docs}
            customPaperSizes={customPaperSizes}
            jumpToPageRef={jumpToPageRef}
            onPageMetaChange={setPageMeta}
          />
        ) : (
          <PrintPreviewSurface
            blob={blob}
            blobUrl={blobUrl}
            mimeType={mimeType}
            filename={filename}
            pageCount={pageCount}
            config={config}
            customPaperSizes={customPaperSizes}
            capabilities={capabilities}
            docPhysicalMeta={docPhysicalMeta}
            loading={loading}
            error={error}
            onRetry={retry}
            jumpToPageRef={jumpToPageRef}
            onPageMetaChange={setPageMeta}
          />
        )}
        <DocumentPreviewFooter
          config={config}
          pageCount={pageCount}
          activeIndex={pageMeta?.activeIndex}
          selectedPages={pageMeta?.selectedPages}
          isPdf={pageMeta?.isPdf ?? isPdfDocument(filename, mimeType ?? propMimeType)}
          onJumpToPage={(nextIdx) => jumpToPageRef.current?.(nextIdx)}
          onAdjust={canEditImage ? onAdjust : undefined}
          onUpdateConfig={onUpdateConfig}
        />
      </div>
    </div>
  );
}
