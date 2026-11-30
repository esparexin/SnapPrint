'use client';

import React, { useState } from 'react';
import { OrderRecord, QuoteItemBreakdown } from '@snapprint/contracts';
import { resolveFormatLabel } from '@snapprint/domain';
import {
  deletedBadgeStyle,
  getPreviewStyle,
  nameWrapStyle,
  purgeBtnStyle,
  resolveDocumentPreviewStatus,
  rowStyle,
} from './order-document-preview-label';
import { OrderDocumentPurgeModal } from './order-document-purge-modal';
import { EyeIcon, EyeOffIcon, LockIcon, TrashIcon } from './order-queue-icons';

interface OrderQueueDocumentRowProps {
  order: OrderRecord;
  item: QuoteItemBreakdown;
  isUnavailable?: boolean;
  onPreview: (order: OrderRecord, item: QuoteItemBreakdown) => void;
  onDeleteDocument?: (orderId: string, assetId: string) => Promise<void>;
}

export function OrderQueueDocumentRow({
  order,
  item,
  isUnavailable = false,
  onPreview,
  onDeleteDocument,
}: OrderQueueDocumentRowProps) {
  const [showPurgeModal, setShowPurgeModal] = useState(false);
  const [purging, setPurging] = useState(false);
  const isDeleted = Boolean(item.isDeleted);
  const isCancelled = order.status === 'cancelled';
  const isCompleted = order.status === 'completed';
  const isPreviewAvailable = !isDeleted && !isCancelled && !isUnavailable;

  const {
    title: previewBtnTitle,
    label: previewBtnText,
    iconType,
  } = resolveDocumentPreviewStatus(isUnavailable, isCancelled, isDeleted, item.filename);

  const handlePurge = async () => {
    setPurging(true);
    try {
      await onDeleteDocument?.(order.orderId, item.assetId);
      setShowPurgeModal(false);
    } finally {
      setPurging(false);
    }
  };

  return (
    <div style={rowStyle}>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          minWidth: 0,
          flex: 1,
          marginRight: '8px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
          <span style={nameWrapStyle} title={item.filename}>
            <span style={{ fontWeight: 500, color: '#0f172a' }}>{item.filename}</span>
          </span>
          {isDeleted && (
            <span style={deletedBadgeStyle}>
              <LockIcon size={10} style={{ marginRight: '3px' }} /> DELETED
            </span>
          )}
        </div>
        <div style={{ color: '#64748b', fontSize: '11px', marginTop: '1px' }}>
          {resolveFormatLabel(item.paperSize)}, {item.colorMode === 'color' ? 'Color' : 'B&W'},{' '}
          {item.sides === 'double_sided' ? 'Duplex' : '1-Sided'}, {item.sheetsCount} sh ×{' '}
          {item.copies}
        </div>
      </div>

      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
        <span style={{ fontWeight: 500, fontSize: '11px' }}>
          ₹{(item.subtotalMinor / 100).toFixed(2)}
        </span>
        <button
          type="button"
          onClick={() => isPreviewAvailable && onPreview(order, item)}
          disabled={!isPreviewAvailable}
          title={previewBtnTitle}
          aria-label={previewBtnTitle}
          style={getPreviewStyle(isPreviewAvailable)}
        >
          {iconType === 'eye' && <EyeIcon size={12} style={{ marginRight: '4px' }} />}
          {iconType === 'eye_off' && <EyeOffIcon size={12} style={{ marginRight: '4px' }} />}
          {iconType === 'lock' && <LockIcon size={11} style={{ marginRight: '4px' }} />}
          <span>{previewBtnText}</span>
        </button>
        {isCompleted && !isDeleted && onDeleteDocument && (
          <button
            type="button"
            onClick={() => setShowPurgeModal(true)}
            style={purgeBtnStyle}
            title="Purge document binary from storage"
            aria-label="Purge document binary from storage"
          >
            <TrashIcon size={11} style={{ marginRight: '4px' }} />
            Purge
          </button>
        )}
      </span>

      {showPurgeModal && (
        <OrderDocumentPurgeModal
          filename={item.filename}
          purging={purging}
          onConfirm={handlePurge}
          onClose={() => !purging && setShowPurgeModal(false)}
        />
      )}
    </div>
  );
}
