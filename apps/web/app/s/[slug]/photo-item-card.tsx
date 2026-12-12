'use client';

import React from 'react';
import type { AllowedMimeType } from '@snapprint/contracts';
import { isSupportedPrintDocument } from '@snapprint/domain';
import type { LayoutUpload } from './smart-paper-workflow-actions';
import { AlertIcon, FileTextIcon, TrashIcon } from './storefront-icons';

export interface UploadItem {
  id: string;
  file: File;
  mimeType?: AllowedMimeType;
  previewUrl: string;
  status: 'pending' | 'uploading' | 'completed' | 'failed';
  error?: string;
  uploadProgress?: number;
  assetId?: string;
  widthPx?: number;
  heightPx?: number;
  hasReliablePhysicalSize?: boolean;
  physicalWidthMm?: number;
  physicalHeightMm?: number;
  pageCount?: number;
  expiresAt?: string;
  abortController?: AbortController;
  layoutUpload?: LayoutUpload;
}

interface PhotoItemCardProps {
  item: UploadItem;
  onRetry: (id: string) => void;
  onCancel: (id: string) => void;
  onDelete: (id: string) => void;
}

const fileNameStyle: React.CSSProperties = {
  fontWeight: 600,
  fontSize: '14px',
  color: '#0f172a',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
};

const errorBoxStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  gap: '4px',
  fontSize: '11px',
  color: '#dc2626',
  marginTop: '4px',
  wordBreak: 'break-word',
  overflowWrap: 'anywhere',
};

export function PhotoItemCard({ item, onRetry, onCancel, onDelete }: PhotoItemCardProps) {
  const sizeMb = (item.file.size / (1024 * 1024)).toFixed(2);
  const isPdf = isSupportedPrintDocument(item.file.name, item.mimeType ?? item.file.type);

  return (
    <div className="sf-upload-item">
      {isPdf ? (
        <div className="sf-upload-thumb-pdf" aria-hidden="true">
          <FileTextIcon size={24} />
        </div>
      ) : (
        <img src={item.previewUrl} alt={item.file.name} className="sf-upload-thumb-img" />
      )}

      <div style={{ flex: 1, minWidth: 0 }}>
        <div title={item.file.name} style={fileNameStyle}>
          {item.file.name}
        </div>
        <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
          {sizeMb} MB
          {item.pageCount && ` · ${item.pageCount} ${item.pageCount === 1 ? 'page' : 'pages'}`}
        </div>

        {item.status === 'uploading' && (
          <div style={{ marginTop: '6px' }}>
            <div
              role="progressbar"
              aria-label={`Uploading ${item.file.name}`}
              aria-valuenow={item.uploadProgress === 100 ? undefined : item.uploadProgress}
              className="sf-upload-track"
            >
              <div
                className="sf-upload-progress-fill"
                style={
                  item.uploadProgress === undefined || item.uploadProgress === 100
                    ? undefined
                    : { width: `${item.uploadProgress}%`, animation: 'none' }
                }
              />
            </div>
            <span
              style={{ fontSize: '11px', color: '#0284c7', marginTop: '2px', display: 'block' }}
            >
              {item.uploadProgress === 100
                ? 'Checking and saving file…'
                : item.uploadProgress === undefined
                  ? 'Uploading file…'
                  : `Uploading file… ${item.uploadProgress}%`}
            </span>
          </div>
        )}

        {item.status === 'failed' && (
          <div role="alert" style={errorBoxStyle}>
            <span style={{ flexShrink: 0, marginTop: '1px' }}>
              <AlertIcon size={12} />
            </span>
            <span>{item.error || 'Upload failed'}</span>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', gap: '4px', flexShrink: 0, alignItems: 'center' }}>
        {item.status === 'uploading' && (
          <button
            type="button"
            onClick={() => onCancel(item.id)}
            className="sf-upload-item-btn"
            style={{ backgroundColor: '#f1f5f9', border: '1px solid #cbd5e1', color: '#334155' }}
          >
            Cancel
          </button>
        )}
        {item.status === 'failed' && (
          <button
            type="button"
            onClick={() => onRetry(item.id)}
            className="sf-upload-item-btn"
            style={{
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#dc2626',
              fontWeight: 600,
            }}
          >
            Retry
          </button>
        )}
        <button
          type="button"
          onClick={() => onDelete(item.id)}
          aria-label={`Delete ${item.file.name}`}
          title="Delete"
          className="sf-upload-item-btn"
          style={{
            minWidth: '44px',
            padding: '6px',
            backgroundColor: 'transparent',
            border: 'none',
            color: '#64748b',
          }}
        >
          <TrashIcon size={16} />
        </button>
      </div>
    </div>
  );
}
