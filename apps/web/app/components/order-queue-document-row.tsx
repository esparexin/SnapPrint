'use client';

import React from 'react';
import { OrderRecord, QuoteItemBreakdown } from '@snapprint/contracts';
import {
  formatCurrencyMinor,
  resolveDocumentDeletionState,
  resolveFormatLabel,
} from '@snapprint/domain';
import { DocumentRetentionBadge } from './document-retention-badge';
import { nameWrapStyle, rowStyle } from './order-document-preview-label';

interface OrderQueueDocumentRowProps {
  order: OrderRecord;
  item: QuoteItemBreakdown;
  isUnavailable?: boolean;
  retentionNowMs?: number;
  onPreview: (order: OrderRecord, item: QuoteItemBreakdown) => void;
}

export function OrderQueueDocumentRow({
  order,
  item,
  isUnavailable = false,
  retentionNowMs,
  onPreview,
}: OrderQueueDocumentRowProps) {
  const retentionState = resolveDocumentDeletionState(item, retentionNowMs);
  const isDeleted = retentionState === 'deleted';
  const isExpiredOrPending = retentionState === 'deletion_pending';
  const isCancelled = order.status === 'cancelled';
  const isPreviewAvailable = !isDeleted && !isExpiredOrPending && !isCancelled && !isUnavailable;

  return (
    <div style={rowStyle}>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          minWidth: 0,
          flex: 1,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            minWidth: 0,
            flexWrap: 'wrap',
          }}
        >
          <span
            style={{
              ...nameWrapStyle,
              cursor: isPreviewAvailable ? 'pointer' : 'default',
            }}
            onClick={() => isPreviewAvailable && onPreview(order, item)}
            title={isPreviewAvailable ? `Preview ${item.filename}` : item.filename}
          >
            <span
              style={{
                fontWeight: 500,
                color: isPreviewAvailable ? '#0369a1' : '#0f172a',
              }}
            >
              {item.filename}
            </span>
          </span>
          <DocumentRetentionBadge item={item} nowMs={retentionNowMs} />
        </div>
        <div
          style={{ color: '#64748b', fontSize: '11px', marginTop: '1px', overflowWrap: 'anywhere' }}
        >
          {resolveFormatLabel(item.paperSize, undefined, item.paperSizeLabel)},{' '}
          {item.colorMode === 'color' ? 'Color' : 'B&W'},{' '}
          {item.sides === 'double_sided' ? 'Duplex' : '1-Sided'}, {item.sheetsCount} sh ×{' '}
          {item.copies}
          {order.items.length > 1 && (
            <span style={{ color: '#334155', fontWeight: 500 }}>
              {' '}
              · {formatCurrencyMinor(item.subtotalMinor)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
