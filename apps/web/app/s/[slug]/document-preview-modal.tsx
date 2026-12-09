'use client';

import React from 'react';
import { CustomPaperSizeSummary, DocumentPrintConfig } from '@snapprint/contracts';
import { PrintPreviewSurface } from '../../components/print-preview-surface';
import { useCustomerDocumentPreview } from '../../hooks/use-customer-document-preview';
import { useDialog } from '../../hooks/use-dialog';
import { DocumentPreviewFooter } from './document-preview-footer';
import { DocumentPreviewHeader } from './document-preview-header';

interface DocumentPreviewModalProps {
  slug: string;
  sessionId: string;
  token: string;
  filename: string;
  pageCount: number;
  config: DocumentPrintConfig;
  localPreviewUrl?: string;
  customPaperSizes?: readonly CustomPaperSizeSummary[];
  onClose: () => void;
  onAdjust?: () => void;
}

export function DocumentPreviewModal({
  slug,
  sessionId,
  token,
  filename,
  pageCount,
  config,
  localPreviewUrl,
  customPaperSizes,
  onClose,
  onAdjust,
}: DocumentPreviewModalProps) {
  const { blob, blobUrl, mimeType, loading, error, retry } = useCustomerDocumentPreview(
    slug,
    sessionId,
    config.assetId,
    token,
    localPreviewUrl
  );
  const { handleBackdropClick, swipeHandlers } = useDialog({
    isOpen: true,
    onClose,
    enableSwipeDown: true,
  });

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
          config={config}
          pageCount={pageCount}
          customPaperSizes={customPaperSizes}
          onClose={onClose}
        />
        <PrintPreviewSurface
          blob={blob}
          blobUrl={blobUrl}
          mimeType={mimeType}
          filename={filename}
          pageCount={pageCount}
          config={config}
          customPaperSizes={customPaperSizes}
          loading={loading}
          error={error}
          onRetry={retry}
        />
        <DocumentPreviewFooter config={config} pageCount={pageCount} onAdjust={onAdjust} />
      </div>
    </div>
  );
}
