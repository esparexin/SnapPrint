'use client';

import React from 'react';
import { CustomPaperSize, PaperSize, STANDARD_PAPER_CATALOGUE } from '@snapprint/contracts';
import { PAPER_DIMENSIONS, resolveFormatLabel } from '@snapprint/domain';

interface PrinterPaperSizePickerProps {
  selectedSizes: PaperSize[];
  customSizes?: CustomPaperSize[];
  onToggleSize: (size: PaperSize) => void;
}

export function PrinterPaperSizePicker({
  selectedSizes,
  customSizes = [],
  onToggleSize,
}: PrinterPaperSizePickerProps) {
  const standardIds = STANDARD_PAPER_CATALOGUE.map((s) => s.id as PaperSize);
  const customIds = customSizes.map((c) => c.id as PaperSize);
  const allAvailable = Array.from(new Set([...standardIds, ...customIds]));

  return (
    <div style={{ marginTop: '10px' }}>
      <label
        style={{
          fontSize: '0.8125rem',
          fontWeight: 600,
          color: '#334155',
          display: 'block',
          marginBottom: '6px',
        }}
      >
        Supported Paper Sizes for this Printer (select to enable/disable):
      </label>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
        {allAvailable.map((size) => {
          const isSelected = selectedSizes.includes(size);
          const custom = customSizes.find((c) => c.id === size);
          const cat = STANDARD_PAPER_CATALOGUE.find((s) => s.id === size);
          const label = custom ? custom.name : cat ? cat.name : resolveFormatLabel(size);
          const dim = custom
            ? `${custom.width}×${custom.height} ${custom.unit}`
            : PAPER_DIMENSIONS[size]
              ? `${PAPER_DIMENSIONS[size].widthMm}×${PAPER_DIMENSIONS[size].heightMm}mm`
              : '';

          return (
            <button
              key={size}
              type="button"
              onClick={() => onToggleSize(size)}
              style={{
                minHeight: '44px',
                padding: '6px 12px',
                borderRadius: '6px',
                fontSize: '0.8125rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                transition: 'all 0.15s ease-in-out',
                backgroundColor: isSelected ? '#e0f2fe' : '#f8fafc',
                border: `1.5px solid ${isSelected ? '#0284c7' : '#cbd5e1'}`,
                color: isSelected ? '#0369a1' : '#64748b',
              }}
              aria-pressed={isSelected}
            >
              <span>{isSelected ? `✓ ${label}` : `+ ${label}`}</span>
              {dim && <span style={{ fontSize: '10px', opacity: 0.85 }}>({dim})</span>}
              <span
                style={{
                  fontSize: '9px',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  padding: '1px 4px',
                  borderRadius: '3px',
                  backgroundColor: isSelected ? '#0284c7' : '#e2e8f0',
                  color: isSelected ? '#ffffff' : '#64748b',
                }}
              >
                {isSelected ? 'Active' : 'Off'}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
