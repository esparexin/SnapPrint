'use client';

import React from 'react';
import { OrderRecord, QuoteItemBreakdown } from '@snapprint/contracts';
import { resolveFormatLabel } from '@snapprint/domain';
import { deletedBadgeStyle, nameWrapStyle, rowStyle } from './order-document-preview-label';
import { LockIcon } from './order-queue-icons';

interface OrderQueueDocumentRowProps {
  order: OrderRecord;
  item: QuoteItemBreakdown;
  isUnavailable?: boolean;
  onPreview: (order: OrderRecord, item: QuoteItemBreakdown) => void;
}

export function OrderQueueDocumentRow({
  order,
  item,
  isUnavailable = false,
  onPreview,
}: OrderQueueDocumentRowProps) {
  const isDeleted = Boolean(item.isDeleted);
  const isCancelled = order.status === 'cancelled';
  const isPreviewAvailable = !isDeleted && !isCancelled && !isUnavailable;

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
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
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
          {isDeleted && (
            <span style={deletedBadgeStyle}>
              <LockIcon size={10} style={{ marginRight: '3px' }} /> DELETED
            </span>
          )}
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
              · ₹{(item.subtotalMinor / 100).toFixed(2)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
