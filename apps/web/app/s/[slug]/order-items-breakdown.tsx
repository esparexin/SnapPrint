'use client';

import React from 'react';
import { CustomPaperSizeSummary, QuoteItemBreakdown } from '@snapprint/contracts';
import { resolveFormatLabel } from './format-size-label';

interface OrderItemsBreakdownProps {
  items: QuoteItemBreakdown[];
  customPaperSizes?: readonly CustomPaperSizeSummary[];
}

export function OrderItemsBreakdown({ items, customPaperSizes }: OrderItemsBreakdownProps) {
  return (
    <div style={{ display: 'grid', gap: '6px', marginBottom: '10px', minWidth: 0, width: '100%' }}>
      {items.map((item, idx) => (
        <div
          key={idx}
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '8px',
            padding: '7px 10px',
            backgroundColor: '#f8fafc',
            borderRadius: '6px',
            fontSize: '12px',
            minWidth: 0,
            width: '100%',
            boxSizing: 'border-box',
          }}
        >
          <div style={{ minWidth: 0, flex: 1, overflow: 'hidden' }}>
            <div
              title={item.filename}
              style={{
                fontWeight: 600,
                fontSize: '12.5px',
                color: '#1e293b',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {item.filename}
            </div>
            <div
              style={{
                fontSize: '11px',
                color: '#64748b',
                lineHeight: 1.3,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {resolveFormatLabel(item.paperSize, customPaperSizes)} ·{' '}
              {item.colorMode === 'color' ? 'Color' : 'B&W'} ·{' '}
              {item.sides === 'double_sided' ? 'Duplex' : '1-Sided'} · {item.sheetsCount}{' '}
              {item.sheetsCount === 1 ? 'sheet' : 'sheets'} × {item.copies}{' '}
              {item.copies === 1 ? 'copy' : 'copies'}
            </div>
          </div>
          <div
            style={{
              fontWeight: 600,
              fontSize: '12.5px',
              color: '#0f172a',
              flexShrink: 0,
              textAlign: 'right',
              whiteSpace: 'nowrap',
            }}
          >
            ₹{(item.subtotalMinor / 100).toFixed(2)}
          </div>
        </div>
      ))}
    </div>
  );
}
