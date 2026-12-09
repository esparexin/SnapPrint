'use client';

import React from 'react';
import {
  QR_STAND_PRESETS,
  QrStandPreset,
  QrStandSizeId,
  formatStandDimensions,
} from '../../src/qr-stand-card';

interface StudioQrSizeSelectorProps {
  selectedSize: QrStandSizeId;
  onSelectSize: (size: QrStandSizeId) => void;
  activePreset: QrStandPreset;
}

export function StudioQrSizeSelector({
  selectedSize,
  onSelectSize,
  activePreset,
}: StudioQrSizeSelectorProps) {
  return (
    <div style={{ marginBottom: '12px' }}>
      <div
        role="radiogroup"
        aria-label="Stand card print size"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
          gap: '8px',
          marginBottom: '8px',
        }}
      >
        {QR_STAND_PRESETS.map((preset) => {
          const isSelected = preset.id === selectedSize;
          return (
            <button
              key={preset.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              data-size-preset={preset.id}
              onClick={() => onSelectSize(preset.id)}
              style={{
                minHeight: '44px',
                padding: '6px 8px',
                borderRadius: '8px',
                border: isSelected ? '2px solid #0284c7' : '1px solid #cbd5e1',
                backgroundColor: isSelected ? '#f0f9ff' : '#ffffff',
                color: isSelected ? '#0369a1' : '#334155',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '2px',
              }}
            >
              <span style={{ fontSize: '12.5px', fontWeight: 700, lineHeight: 1.2 }}>
                {preset.label}
              </span>
              <span style={{ fontSize: '11px', fontWeight: 500, opacity: 0.9, lineHeight: 1.2 }}>
                {formatStandDimensions(preset)}
              </span>
            </button>
          );
        })}
      </div>

      <div
        data-testid="qr-stand-dimensions-summary"
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          gap: '6px',
          fontSize: '11.5px',
          color: '#475569',
          padding: '6px 10px',
          backgroundColor: '#f8fafc',
          border: '1px solid #e2e8f0',
          borderRadius: '6px',
        }}
      >
        <span>
          Size: <strong style={{ color: '#0f172a' }}>{formatStandDimensions(activePreset)}</strong>{' '}
          (Portrait)
        </span>
        <span>
          QR area:{' '}
          <strong style={{ color: '#0f172a' }}>
            {activePreset.qrSizeMm} × {activePreset.qrSizeMm} mm
          </strong>
        </span>
      </div>
    </div>
  );
}
