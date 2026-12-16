'use client';

import React from 'react';
import { ShopCapabilitiesConfigSchema } from '@snapprint/contracts';
import { ControlledNumericInput } from './controlled-numeric-input';

export const DEFAULT_PRINTS_ALLOWED = ShopCapabilitiesConfigSchema.parse({}).autoPrintMaxPages;

export function validatePrintsAllowedInput(
  enabled: boolean,
  rawValue: string
): { valid: true; limit?: number } | { valid: false; error: string } {
  if (!enabled) return { valid: true };
  const trimmed = rawValue.trim();
  if (!/^\d+$/.test(trimmed)) {
    return { valid: false, error: 'Enter a valid whole-number print limit between 1 and 500.' };
  }
  const parsed = ShopCapabilitiesConfigSchema.shape.autoPrintMaxPages.safeParse(Number(trimmed));
  if (!parsed.success) {
    return { valid: false, error: 'Enter a valid whole-number print limit between 1 and 500.' };
  }
  return { valid: true, limit: parsed.data };
}

export interface PrintsAllowedFieldProps {
  enabled: boolean;
  value: string;
  onToggleEnabled: (enabled: boolean) => void;
  onValueChange: (val: string) => void;
  inputId?: string;
  boxStyle?: React.CSSProperties;
  disabled?: boolean;
}

export function PrintsAllowedField({
  enabled,
  value,
  onToggleEnabled,
  onValueChange,
  inputId = 'auto-print-threshold',
  boxStyle,
  disabled = false,
}: PrintsAllowedFieldProps) {
  const toggleId = `${inputId}-toggle`;
  return (
    <div style={boxStyle}>
      <label
        htmlFor={toggleId}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          fontSize: '0.875rem',
          fontWeight: 600,
          color: '#334155',
          cursor: disabled ? 'not-allowed' : 'pointer',
        }}
      >
        <input
          id={toggleId}
          type="checkbox"
          checked={enabled}
          disabled={disabled}
          onChange={(e) => onToggleEnabled(e.target.checked)}
        />
        <span>Prints Allowed Limit per Order</span>
      </label>
      <p style={{ fontSize: '0.75rem', color: '#64748b', margin: '4px 0 8px' }}>
        {enabled
          ? 'Customers exceeding this number of physical sheets per order are asked to contact the shop instead of checking out.'
          : 'No limit active — customers can submit orders of any sheet count.'}
      </p>
      {enabled && (
        <div
          style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem 0.75rem' }}
        >
          <label
            htmlFor={inputId}
            style={{ fontWeight: 500, fontSize: '0.8125rem', color: '#334155' }}
          >
            Max Sheets per Order:
          </label>
          <ControlledNumericInput
            id={inputId}
            allowDecimals={false}
            min={1}
            max={500}
            required
            disabled={disabled}
            value={value}
            onChange={(nextVal) => onValueChange(String(nextVal))}
            style={{
              padding: '8px 10px',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              fontSize: '1rem',
              maxWidth: '160px',
            }}
          />
        </div>
      )}
    </div>
  );
}
