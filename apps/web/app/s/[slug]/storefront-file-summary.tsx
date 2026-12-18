'use client';

import React from 'react';
import { UploadLimits } from '@snapprint/contracts';
import { UploadedDocInfo } from './document-print-workflow-helpers';
import { PhotoItemCard, UploadItem } from './photo-item-card';
import type { DerivedItemState } from './storefront-workflow-state';
import { FileTextIcon, PlusIcon, TrashIcon } from './storefront-icons';

interface StorefrontFileSummaryProps {
  docs: readonly UploadedDocInfo[];
  itemStates: readonly DerivedItemState[];
  activeAssetId: string | null;
  pendingItems: readonly UploadItem[];
  removingKeys: readonly string[];
  totalItemsCount: number;
  onSelectItem: (assetId: string) => void;
  onAddFiles: () => void;
  onRemoveAsset: (assetId: string) => void;
  onRetryUpload: (id: string) => void;
  onCancelUpload: (id: string) => void;
  onDeletePendingItem: (id: string) => void;
}

export function StorefrontFileSummary({
  docs,
  itemStates,
  activeAssetId,
  pendingItems,
  removingKeys,
  totalItemsCount,
  onSelectItem,
  onAddFiles,
  onRemoveAsset,
  onRetryUpload,
  onCancelUpload,
  onDeletePendingItem,
}: StorefrontFileSummaryProps) {
  const isAtLimit = totalItemsCount >= UploadLimits.maxFilesPerSession;
  const stateById = new Map(itemStates.map((s) => [s.assetId, s]));

  return (
    <div className="sf-file-summary">
      <div className="sf-file-summary-hdr">
        <span className="sf-file-summary-title">Files ({docs.length})</span>
        <button
          type="button"
          onClick={onAddFiles}
          disabled={isAtLimit}
          className="sf-secondary-btn"
        >
          <PlusIcon size={14} />
          Add Files
        </button>
      </div>

      <div className="sf-file-chip-list" role="list" aria-label="Uploaded files">
        {docs.map((doc) => {
          const state = stateById.get(doc.assetId);
          const isActive = doc.assetId === activeAssetId;
          const isImage = state?.kind === 'image';
          const isRemoving = removingKeys.includes(doc.assetId);
          const needsAttention = state ? !state.isComplete : false;
          const subtext = isImage
            ? state?.isSmartPaperMember
              ? 'Custom layout'
              : 'Image'
            : `${doc.pageCount} ${doc.pageCount === 1 ? 'page' : 'pages'}${needsAttention ? ' · Select pages' : ''}`;

          return (
            <div
              key={doc.assetId}
              role="listitem"
              className={
                isActive
                  ? 'sf-file-chip sf-file-chip--active'
                  : needsAttention
                    ? 'sf-file-chip sf-file-chip--warn'
                    : 'sf-file-chip'
              }
            >
              <button
                type="button"
                onClick={() => onSelectItem(doc.assetId)}
                aria-current={isActive ? 'true' : undefined}
                className="sf-file-chip-btn"
              >
                {isImage && doc.previewUrl ? (
                  <img src={doc.previewUrl} alt="" className="sf-file-chip-thumb" />
                ) : (
                  <span className="sf-file-chip-icon" aria-hidden="true">
                    <FileTextIcon size={16} />
                  </span>
                )}
                <span className="sf-file-chip-meta">
                  <span className="sf-file-chip-name" title={doc.filename}>
                    {doc.filename}
                  </span>
                  <span className="sf-file-chip-sub">{subtext}</span>
                </span>
              </button>
              <button
                type="button"
                onClick={() => onRemoveAsset(doc.assetId)}
                disabled={isRemoving}
                aria-label={`Remove ${doc.filename}`}
                title={`Remove ${doc.filename}`}
                className="sf-file-chip-remove"
              >
                <TrashIcon size={14} />
              </button>
            </div>
          );
        })}
      </div>

      {pendingItems.length > 0 && (
        <div className="sf-pending-uploads">
          {pendingItems.map((item) => (
            <PhotoItemCard
              key={item.id}
              item={item}
              onRetry={onRetryUpload}
              onCancel={onCancelUpload}
              onDelete={onDeletePendingItem}
            />
          ))}
        </div>
      )}
    </div>
  );
}
