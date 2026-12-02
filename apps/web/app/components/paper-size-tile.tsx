'use client';

import React from 'react';
import { CustomPaperSize, PaperSize } from '@snapprint/contracts';
import { getCompactSizeBtnStyle } from './printer-compact-styles';
import type { CustomSizeDraftValues } from './custom-size-inline-form';

interface PaperSizeTileProps {
  size: PaperSize;
  label: string;
  dimensions: string;
  isSelected: boolean;
  custom?: CustomPaperSize;
  onToggle: (size: PaperSize) => void;
  onEditCustom?: (values: CustomSizeDraftValues) => void;
  onDeleteCustom?: (id: string) => void;
}

const linkBtnStyle = (color: string): React.CSSProperties => ({
  background: 'none',
  border: 'none',
  padding: '3px 4px',
  minHeight: '24px',
  color,
  fontWeight: 600,
  cursor: 'pointer',
  fontSize: '11px',
});

export function PaperSizeTile({
  size,
  label,
  dimensions,
  isSelected,
  custom,
  onToggle,
  onEditCustom,
  onDeleteCustom,
}: PaperSizeTileProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
      <button
        type="button"
        onClick={() => onToggle(size)}
        aria-pressed={isSelected}
        aria-label={`${isSelected ? 'Remove' : 'Add'} ${label}${dimensions ? ` (${dimensions})` : ''}`}
        style={getCompactSizeBtnStyle(isSelected)}
      >
        <span
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '4px',
            fontSize: '0.75rem',
            fontWeight: 700,
            lineHeight: 1.2,
          }}
        >
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {label}
          </span>
          <span aria-hidden="true" style={{ fontSize: '0.875rem', fontWeight: 700 }}>
            {isSelected ? '×' : '+'}
          </span>
        </span>
        {dimensions && (
          <span
            style={{
              fontSize: '10px',
              lineHeight: 1.15,
              color: isSelected ? '#0369a1' : '#64748b',
              whiteSpace: 'nowrap',
            }}
          >
            {dimensions}
          </span>
        )}
      </button>
      {custom && onEditCustom && (
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0 2px' }}>
          <button
            type="button"
            aria-label={`Edit ${label}`}
            onClick={() =>
              onEditCustom({
                id: custom.id,
                name: custom.name,
                width: custom.width,
                height: custom.height,
                unit: custom.unit,
              })
            }
            style={linkBtnStyle('#0284c7')}
          >
            Edit
          </button>
          {onDeleteCustom && (
            <button
              type="button"
              aria-label={`Remove ${label}`}
              onClick={() => onDeleteCustom(custom.id)}
              style={linkBtnStyle('#dc2626')}
            >
              Remove
            </button>
          )}
        </div>
      )}
    </div>
  );
}
