'use client';

import React from 'react';
import { CustomPaperSizeSummary, QuoteItemBreakdown } from '@snapprint/contracts';
import { formatCurrencyMinor } from '@snapprint/domain';
import { resolveFormatLabel } from './format-size-label';

interface OrderItemsBreakdownProps {
  items: QuoteItemBreakdown[];
  customPaperSizes?: readonly CustomPaperSizeSummary[];
}

function formatBreakdownTitle(item: QuoteItemBreakdown, totalItems: number): string {
  if (!item.smartPaperLayoutHash) return item.filename;
  const groupMatch = item.filename.match(/Group\s+(\d+)/i);
  if (totalItems <= 1 || !groupMatch) return 'Custom Page Layout';
  return `Custom Page Layout (${groupMatch[1]})`;
}

export function OrderItemsBreakdown({ items, customPaperSizes }: OrderItemsBreakdownProps) {
  return (
    <div style={{ display: 'grid', gap: '6px', marginBottom: '10px', minWidth: 0, width: '100%' }}>
      {items.map((item, idx) => (
        <div
          key={idx}
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
            padding: '7px 10px',
            backgroundColor: '#f8fafc',
            borderRadius: '6px',
            fontSize: '12px',
            minWidth: 0,
            width: '100%',
            boxSizing: 'border-box',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'baseline',
              gap: '8px',
              minWidth: 0,
              width: '100%',
            }}
          >
            <div
              title={formatBreakdownTitle(item, items.length)}
              style={{
                fontWeight: 600,
                fontSize: '12.5px',
                color: '#1e293b',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                minWidth: 0,
                flex: 1,
              }}
            >
              {formatBreakdownTitle(item, items.length)}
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
              {formatCurrencyMinor(item.subtotalMinor)}
            </div>
          </div>
          <div
            style={{
              fontSize: '11px',
              color: '#64748b',
              lineHeight: 1.3,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
            }}
          >
            <span
              style={{
                display: 'inline-block',
                width: '7px',
                height: '7px',
                borderRadius: '50%',
                flexShrink: 0,
                background:
                  item.colorMode === 'color'
                    ? 'linear-gradient(135deg, #ec4899, #8b5cf6, #06b6d4)'
                    : '#1e293b',
              }}
            />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {resolveFormatLabel(item.paperSize, customPaperSizes, item.paperSizeLabel)} ·{' '}
              {item.colorMode === 'color' ? 'Color' : 'B&W'} ·{' '}
              {item.sides === 'double_sided' ? 'Duplex' : '1-Sided'}
              {(item.pagesPerSheet ?? 1) > 1 ? ` · ${item.pagesPerSheet}/sheet` : ''} ·{' '}
              {item.sheetsCount} {item.sheetsCount === 1 ? 'sheet' : 'sheets'} × {item.copies}{' '}
              {item.copies === 1 ? 'copy' : 'copies'}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}
