'use client';

import React from 'react';
import { formatCurrencyMinor } from '@snapprint/domain';
import { ControlledNumericInput } from './controlled-numeric-input';
import { buildFieldDescribedBy, FieldErrorMessage } from './form';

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
  fontSize: '16px', // Prevents iOS mobile auto-zoom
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
  const regularError = regularMinor === undefined ? 'Enter a price (0 or more).' : null;
  const floorError =
    showFirstPrint &&
    regularMinor !== undefined &&
    firstPrintMinor !== undefined &&
    firstPrintMinor < regularMinor
      ? `Must be at least ${formatCurrencyMinor(regularMinor)}.`
      : null;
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
        className="sp-control sp-control--compact"
        allowDecimals
        maxDecimalPlaces={2}
        min={0}
        style={{
          ...inputStyle,
          borderColor: regularError ? '#dc2626' : '#cbd5e1',
        }}
        value={regularMinor !== undefined ? regularMinor / 100 : ''}
        onChange={(val) => onChangeRegular(typeof val === 'number' ? val : undefined)}
        aria-label={ariaLabel}
        aria-invalid={Boolean(regularError) || undefined}
        aria-describedby={buildFieldDescribedBy(id, false, Boolean(regularError))}
      />
      <FieldErrorMessage id={`${id}-error`} error={regularError} />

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
            className="sp-control sp-control--compact"
            allowDecimals
            maxDecimalPlaces={2}
            min={0}
            placeholder="Regular price"
            style={{
              ...inputStyle,
              borderColor: floorError ? '#dc2626' : '#cbd5e1',
            }}
            value={firstPrintMinor !== undefined ? firstPrintMinor / 100 : ''}
            onChange={(val) => onChangeFirstPrint(typeof val === 'number' ? val : undefined)}
            aria-label={`${ariaLabel} first print price (optional)`}
            aria-invalid={Boolean(floorError) || undefined}
            aria-describedby={buildFieldDescribedBy(firstId, !floorError, Boolean(floorError))}
          />
          {floorError ? (
            <FieldErrorMessage id={`${firstId}-error`} error={floorError} />
          ) : (
            <div id={`${firstId}-hint`} className="sp-field-hint">
              Leave empty to charge the regular price for every print.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
