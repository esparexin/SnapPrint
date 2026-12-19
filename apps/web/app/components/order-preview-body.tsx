'use client';

import React from 'react';
import { AlertIcon, DocumentIcon } from './portal-icons';
import { OrderDocumentDeletedView } from './order-document-deleted-view';
import {
  previewBoxStyle,
  previewIconWrap,
  previewImgWrapStyle,
} from './order-document-preview-label';
import { ReadOnlyPdfCanvasViewer } from './read-only-pdf-canvas-viewer';

interface OrderPreviewBodyProps {
  isCancelled: boolean;
  isDeleted: boolean;
  isExpired?: boolean;
  loading: boolean;
  error: string | null;
  blob?: Blob | null;
  blobUrl: string | null;
  mimeType: string | null;
  filename: string;
  orderNumber: string;
  onRetry: () => void;
}

export function OrderPreviewBody(props: OrderPreviewBodyProps) {
  const {
    isCancelled,
    isDeleted,
    isExpired = false,
    loading,
    error,
    blob = null,
    blobUrl,
    mimeType,
    filename,
    orderNumber,
    onRetry,
  } = props;
  if (isCancelled) {
    return (
      <div role="status" style={previewBoxStyle('#f8fafc', '#e2e8f0')}>
        <div style={previewIconWrap('#64748b')}>
          <AlertIcon size={28} />
        </div>
        <strong
          style={{ display: 'block', color: '#334155', marginBottom: '4px', fontSize: '15px' }}
        >
          Preview Unavailable
        </strong>
        <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>
          Document preview is unavailable because order {orderNumber} has been cancelled.
        </p>
      </div>
    );
  }

  if (isDeleted || isExpired) return <OrderDocumentDeletedView isExpired={isExpired} />;

  if (loading) {
    return (
      <div role="status" aria-live="polite" style={previewBoxStyle('#f8fafc', '#e2e8f0')}>
        <div style={previewIconWrap('#475569')}>
          <DocumentIcon size={28} />
        </div>
        <strong
          style={{ display: 'block', color: '#334155', fontSize: '14px', marginBottom: '4px' }}
        >
          Loading document preview...
        </strong>
        <span style={{ fontSize: '12px', color: '#64748b' }}>Fetching authorized stream</span>
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" style={previewBoxStyle('#fef2f2', '#fecaca')}>
        <div style={previewIconWrap('#b91c1c')}>
          <AlertIcon size={28} />
        </div>
        <strong
          style={{ display: 'block', color: '#991b1b', fontSize: '14px', marginBottom: '4px' }}
        >
          Document Preview Unavailable
        </strong>
        <p style={{ margin: '0 auto 12px', maxWidth: '380px', fontSize: '13px', color: '#b91c1c' }}>
          {error}
        </p>
        <button
          type="button"
          onClick={onRetry}
          style={{
            minHeight: '44px',
            padding: '6px 18px',
            backgroundColor: '#ffffff',
            border: '1px solid #fca5a5',
            borderRadius: '6px',
            color: '#991b1b',
            fontWeight: 600,
            fontSize: '13px',
            cursor: 'pointer',
          }}
        >
          ↻ Retry Loading
        </button>
      </div>
    );
  }

  if (blobUrl) {
    const isImage = mimeType?.startsWith('image/') || /\.(png|jpe?g|webp|heic)$/i.test(filename);
    return isImage ? (
      <div style={previewImgWrapStyle}>
        <img
          src={blobUrl}
          alt={filename}
          style={{ maxWidth: '100%', maxHeight: '420px', objectFit: 'contain' }}
        />
      </div>
    ) : (
      <ReadOnlyPdfCanvasViewer blob={blob} filename={filename} />
    );
  }

  return null;
}
