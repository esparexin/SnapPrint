'use client';

import React from 'react';
import { ControlledNumericInput } from './controlled-numeric-input';

interface ShopRateFieldCardProps {
  id: string;
  label: string;
  ariaLabel: string;
  regularMinor: number | undefined;
  firstPrintMinor?: number;
  showFirstPrint?: boolean;
  isColor?: boolean;
  onChangeRegular: (rupees: number | undefined) => void;
  onChangeFirstPrint?: (rupees: number | undefined) => void;
}

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '8px 10px',
  fontSize: '16px', // Prevents iOS mobile auto-zoom
  border: '1px solid #cbd5e1',
  borderRadius: '6px',
  boxSizing: 'border-box',
  marginTop: '4px',
};

export function ShopRateFieldCard({
  id,
  label,
  ariaLabel,
  regularMinor,
  firstPrintMinor,
  showFirstPrint = false,
  isColor = false,
  onChangeRegular,
  onChangeFirstPrint,
}: ShopRateFieldCardProps) {
  const firstId = `${id}-first`;
  const isRegularEmpty = regularMinor === undefined;
  const hasFloorError =
    showFirstPrint &&
    regularMinor !== undefined &&
    firstPrintMinor !== undefined &&
    firstPrintMinor < regularMinor;
  const labelColor = isColor ? '#86198f' : '#334155';

  return (
    <div
      style={{
        padding: '10px',
        backgroundColor: isColor ? '#fdf4ff' : '#f8fafc',
        borderRadius: '6px',
        border: isColor ? '1px solid #f5d0fe' : '1px solid #e2e8f0',
      }}
    >
      <label
        htmlFor={id}
        style={{ fontSize: '0.75rem', fontWeight: 700, color: labelColor, display: 'block' }}
      >
        {label}
      </label>
      <ControlledNumericInput
        id={id}
        allowDecimals
        maxDecimalPlaces={2}
        min={0}
        style={{
          ...inputStyle,
          borderColor: isRegularEmpty ? '#dc2626' : '#cbd5e1',
        }}
        value={regularMinor !== undefined ? regularMinor / 100 : ''}
        onChange={(val) => onChangeRegular(typeof val === 'number' ? val : undefined)}
        aria-label={ariaLabel}
        aria-invalid={isRegularEmpty || undefined}
      />
      {isRegularEmpty && (
        <div role="alert" style={{ fontSize: '11px', color: '#dc2626', marginTop: '4px' }}>
          Enter a price (0 or more).
        </div>
      )}

      {showFirstPrint && onChangeFirstPrint && (
        <div style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px dashed #cbd5e1' }}>
          <label
            htmlFor={firstId}
            style={{ fontSize: '0.72rem', fontWeight: 600, color: labelColor, display: 'block' }}
          >
            First print price (optional)
          </label>
          <ControlledNumericInput
            id={firstId}
            allowDecimals
            maxDecimalPlaces={2}
            min={0}
            placeholder="Regular price"
            style={{
              ...inputStyle,
              borderColor: hasFloorError ? '#dc2626' : '#cbd5e1',
            }}
            value={firstPrintMinor !== undefined ? firstPrintMinor / 100 : ''}
            onChange={(val) => onChangeFirstPrint(typeof val === 'number' ? val : undefined)}
            aria-label={`${ariaLabel} first print price (optional)`}
          />
          {hasFloorError ? (
            <div role="alert" style={{ fontSize: '11px', color: '#dc2626', marginTop: '4px' }}>
              Must be at least ₹{(regularMinor / 100).toFixed(2)}.
            </div>
          ) : (
            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
              Leave empty to charge the regular price for every print.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
