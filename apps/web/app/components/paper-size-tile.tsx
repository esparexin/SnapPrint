'use client';

import React from 'react';
import { CustomPaperSize, PaperSize } from '@snapprint/contracts';
import type { CustomSizeDraftValues } from './custom-size-inline-form';
import {
  compactSelectedTileShellStyle,
  compactTileBodyBtnStyle,
  compactTileLabelStyle,
  compactTileLinkBtnStyle,
  compactTileRemoveBtnStyle,
  compactTileUnselectedRowStyle,
} from './printer-custom-size-styles';
import { getCompactSizeBtnStyle } from './printer-compact-styles';

interface PaperSizeTileProps {
  size: PaperSize;
  label: string;
  dimensions: string;
  isSelected: boolean;
  isActive?: boolean;
  custom?: CustomPaperSize;
  onToggle: (size: PaperSize) => void;
  onSelectActive?: (size: PaperSize) => void;
  onEditCustom?: (values: CustomSizeDraftValues) => void;
  onDeleteCustom?: (id: string) => void;
}

export function PaperSizeTile({
  size,
  label,
  dimensions,
  isSelected,
  isActive = false,
  custom,
  onToggle,
  onSelectActive,
  onEditCustom,
  onDeleteCustom,
}: PaperSizeTileProps) {
  const dimStyle: React.CSSProperties = {
    fontSize: '10px',
    lineHeight: 1.15,
    color: isActive ? '#075985' : isSelected ? '#0369a1' : '#64748b',
    whiteSpace: 'nowrap',
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
      {isSelected && onSelectActive ? (
        <div style={compactSelectedTileShellStyle(isActive)}>
          <button
            type="button"
            onClick={() => onSelectActive(size)}
            aria-pressed={isActive}
            aria-label={`Edit rates for ${label}${dimensions ? ` (${dimensions})` : ''}`}
            style={compactTileBodyBtnStyle}
          >
            <span style={compactTileLabelStyle}>{label}</span>
            {dimensions && <span style={dimStyle}>{dimensions}</span>}
          </button>
          <button
            type="button"
            onClick={() => onToggle(size)}
            aria-label={`Remove ${label}${dimensions ? ` (${dimensions})` : ''}`}
            title={`Remove ${label}`}
            style={compactTileRemoveBtnStyle}
          >
            ×
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => onToggle(size)}
          aria-pressed={isSelected}
          aria-label={`${isSelected ? 'Remove' : 'Add'} ${label}${dimensions ? ` (${dimensions})` : ''}`}
          style={getCompactSizeBtnStyle(isSelected, isActive)}
        >
          <span style={compactTileUnselectedRowStyle}>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {label}
            </span>
            <span aria-hidden="true" style={{ fontSize: '0.875rem', fontWeight: 700 }}>
              {isSelected ? '×' : '+'}
            </span>
          </span>
          {dimensions && <span style={dimStyle}>{dimensions}</span>}
        </button>
      )}
      {custom && onEditCustom && (
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0 2px' }}>
          <button
            type="button"
            className="portal-touch-btn"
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
            style={compactTileLinkBtnStyle('#0284c7')}
          >
            Edit
          </button>
          {onDeleteCustom && (
            <button
              type="button"
              className="portal-touch-btn"
              aria-label={`Remove ${label}`}
              onClick={() => onDeleteCustom(custom.id)}
              style={compactTileLinkBtnStyle('#dc2626')}
            >
              Remove
            </button>
          )}
        </div>
      )}
    </div>
  );
}
