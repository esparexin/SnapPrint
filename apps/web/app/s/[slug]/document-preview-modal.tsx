'use client';

import React from 'react';
import { CustomPaperSizeSummary, DocumentPrintConfig } from '@snapprint/contracts';
import { getPhotoPreviewUrl } from '../../../src/upload-client';
import { useCustomerDocumentPreview } from '../../hooks/use-customer-document-preview';
import { useDialog } from '../../hooks/use-dialog';
import { DocumentPreviewFooter } from './document-preview-footer';
import { DocumentPreviewHeader } from './document-preview-header';
import { FileTextIcon } from './storefront-icons';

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
  const fallbackPreviewUrl = getPhotoPreviewUrl(slug, sessionId, config.assetId, token);
  const isPdf = filename.toLowerCase().endsWith('.pdf');
  const { blobUrl, loading, error } = useCustomerDocumentPreview(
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
  const activeUrl = blobUrl || fallbackPreviewUrl;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="document-preview-title"
      className="dialog-overlay"
      onClick={handleBackdropClick}
    >
      <div
        className="dialog-content"
        style={{ maxWidth: '720px', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div {...swipeHandlers} className="dialog-drag-handle" aria-hidden="true" />
        <DocumentPreviewHeader
          filename={filename}
          config={config}
          pageCount={pageCount}
          customPaperSizes={customPaperSizes}
          onClose={onClose}
        />

        <div className="sf-preview-body">
          {loading && (
            <div role="status" aria-live="polite" className="sf-preview-status">
              <FileTextIcon size={24} />
              <span>Loading document preview...</span>
            </div>
          )}
          {!loading && error && (
            <div
              style={{ padding: '24px', textAlign: 'center', color: '#475569', fontSize: '13px' }}
            >
              <p style={{ margin: '0 0 12px' }}>{error}</p>
              <a
                href={fallbackPreviewUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: '#0284c7', fontWeight: 600, textDecoration: 'underline' }}
              >
                Open document in new tab
              </a>
            </div>
          )}
          {!loading && !error && blobUrl && isPdf && (
            <>
              <iframe
                src={blobUrl}
                title={filename}
                style={{
                  width: '100%',
                  height: '460px',
                  maxHeight: 'min(460px, 56vh)',
                  border: 'none',
                }}
              />
              <div style={{ padding: '6px 12px', fontSize: '11.5px', color: '#64748b' }}>
                <a
                  href={activeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: '#0284c7', fontWeight: 600 }}
                >
                  Open PDF in new tab
                </a>
              </div>
            </>
          )}
          {!loading && !error && blobUrl && !isPdf && (
            <img
              src={blobUrl}
              alt={filename}
              style={{ maxWidth: '100%', maxHeight: 'min(500px, 60vh)', objectFit: 'contain' }}
            />
          )}
        </div>
        <DocumentPreviewFooter config={config} onClose={onClose} onAdjust={onAdjust} />
      </div>
    </div>
  );
}
