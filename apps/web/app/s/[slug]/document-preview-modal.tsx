'use client';

import React, { useState } from 'react';
import { CustomPaperSizeSummary, DocumentPrintConfig } from '@snapprint/contracts';
import { getPhotoPreviewUrl } from '../../../src/upload-client';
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
  customPaperSizes?: readonly CustomPaperSizeSummary[];
  onClose: () => void;
}

export function DocumentPreviewModal({
  slug,
  sessionId,
  token,
  filename,
  pageCount,
  config,
  customPaperSizes,
  onClose,
}: DocumentPreviewModalProps) {
  const previewUrl = getPhotoPreviewUrl(slug, sessionId, config.assetId, token);
  const isPdf = filename.toLowerCase().endsWith('.pdf');
  const [loadingPreview, setLoadingPreview] = useState(true);
  const [previewError, setPreviewError] = useState(false);
  const { handleBackdropClick, swipeHandlers } = useDialog({
    isOpen: true,
    onClose,
    enableSwipeDown: true,
  });
  const handleErr = () => {
    setLoadingPreview(false);
    setPreviewError(true);
  };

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
          {loadingPreview && !previewError && (
            <div role="status" aria-live="polite" className="sf-preview-status">
              <FileTextIcon size={24} />
              <span>Loading document preview...</span>
            </div>
          )}
          {previewError ? (
            <div
              style={{ padding: '24px', textAlign: 'center', color: '#475569', fontSize: '13px' }}
            >
              <p style={{ margin: '0 0 12px' }}>Unable to render preview inline in this browser.</p>
              <a
                href={previewUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: '#0284c7', fontWeight: 600, textDecoration: 'underline' }}
              >
                Open document in new tab
              </a>
            </div>
          ) : isPdf ? (
            <>
              <iframe
                src={previewUrl}
                title={filename}
                onLoad={() => setLoadingPreview(false)}
                onError={handleErr}
                style={{
                  width: '100%',
                  height: '460px',
                  maxHeight: 'min(460px, 56vh)',
                  border: 'none',
                }}
              />
              <div style={{ padding: '6px 12px', fontSize: '11.5px', color: '#64748b' }}>
                <a
                  href={previewUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: '#0284c7', fontWeight: 600 }}
                >
                  Open PDF in new tab
                </a>
              </div>
            </>
          ) : (
            <img
              src={previewUrl}
              alt={filename}
              onLoad={() => setLoadingPreview(false)}
              onError={handleErr}
              style={{ maxWidth: '100%', maxHeight: 'min(500px, 60vh)', objectFit: 'contain' }}
            />
          )}
        </div>
        <DocumentPreviewFooter config={config} onClose={onClose} />
      </div>
    </div>
  );
}
