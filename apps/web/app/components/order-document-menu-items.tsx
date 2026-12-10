'use client';

import React from 'react';
import { OrderRecord, QuoteItemBreakdown } from '@snapprint/contracts';
import { resolveDocumentDeletionState } from '@snapprint/domain';
import {
  getPreviewMenuItemStyle,
  purgeMenuItemStyle,
  resolveDocumentPreviewStatus,
} from './order-document-preview-label';
import { EyeIcon, EyeOffIcon, LockIcon, TrashIcon } from './order-queue-icons';

interface OrderDocumentMenuItemsProps {
  order: OrderRecord;
  unavailableAssetIds?: Set<string>;
  retentionNowMs?: number;
  onPreviewItem?: (order: OrderRecord, item: QuoteItemBreakdown) => void;
  canPurgeDocument: boolean;
  onRequestPurge: (item: QuoteItemBreakdown) => void;
  onCloseMenu: () => void;
}

const filenameSpanStyle: React.CSSProperties = {
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
  maxWidth: '175px',
};

export function OrderDocumentMenuItems({
  order,
  unavailableAssetIds,
  retentionNowMs,
  onPreviewItem,
  canPurgeDocument,
  onRequestPurge,
  onCloseMenu,
}: OrderDocumentMenuItemsProps) {
  if (!order.items.length || !onPreviewItem) {
    return null;
  }

  const isCancelled = order.status === 'cancelled';
  const isCompleted = order.status === 'completed';
  const isMulti = order.items.length > 1;

  return (
    <>
      {order.items.map((item, idx) => {
        const retentionState = resolveDocumentDeletionState(item, retentionNowMs);
        const isDeleted = retentionState === 'deleted';
        const isExpired = retentionState === 'deletion_pending';
        const isUnavailable = Boolean(unavailableAssetIds?.has(item.assetId));
        const isPreviewAvailable = !isDeleted && !isExpired && !isCancelled && !isUnavailable;
        const { title, label, iconType } = resolveDocumentPreviewStatus(
          isUnavailable,
          isCancelled,
          isDeleted,
          item.filename,
          isExpired
        );
        const displayLabel = isMulti ? `${label}: ${item.filename}` : label;

        return (
          <React.Fragment key={item.assetId || idx}>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onCloseMenu();
                if (isPreviewAvailable) onPreviewItem(order, item);
              }}
              disabled={!isPreviewAvailable}
              title={title}
              aria-label={title}
              style={getPreviewMenuItemStyle(isPreviewAvailable)}
            >
              {iconType === 'eye' && <EyeIcon size={12} style={{ flexShrink: 0 }} />}
              {iconType === 'eye_off' && <EyeOffIcon size={12} style={{ flexShrink: 0 }} />}
              {iconType === 'lock' && <LockIcon size={11} style={{ flexShrink: 0 }} />}
              <span style={filenameSpanStyle}>{displayLabel}</span>
            </button>

            {isCompleted && !isDeleted && canPurgeDocument && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onCloseMenu();
                  onRequestPurge(item);
                }}
                style={purgeMenuItemStyle}
                title={`Delete ${item.filename} from storage`}
                aria-label={`Delete ${item.filename} from storage`}
              >
                <TrashIcon size={12} style={{ flexShrink: 0 }} />
                <span style={filenameSpanStyle}>
                  {isMulti ? `Delete: ${item.filename}` : 'Delete Now'}
                </span>
              </button>
            )}
          </React.Fragment>
        );
      })}
    </>
  );
}
