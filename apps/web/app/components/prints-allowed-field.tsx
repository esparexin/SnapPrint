'use client';

import React from 'react';
import { ShopCapabilitiesConfigSchema } from '@snapprint/contracts';
import { ControlledNumericInput } from './controlled-numeric-input';
import { buildFieldDescribedBy, CheckboxField, FieldErrorMessage } from './form';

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
  error?: string | null;
  inputRef?: React.Ref<HTMLInputElement>;
  inputId?: string;
  boxStyle?: React.CSSProperties;
  disabled?: boolean;
}

export function PrintsAllowedField({
  enabled,
  value,
  onToggleEnabled,
  onValueChange,
  error,
  inputRef,
  inputId = 'auto-print-threshold',
  boxStyle,
  disabled = false,
}: PrintsAllowedFieldProps) {
  const toggleId = `${inputId}-toggle`;
  const errorId = `${inputId}-error`;
  const describedBy = buildFieldDescribedBy(inputId, false, Boolean(error));
  return (
    <div style={boxStyle}>
      <CheckboxField
        id={toggleId}
        checked={enabled}
        disabled={disabled}
        onChange={(e) => onToggleEnabled(e.target.checked)}
        label="Prints Allowed Limit per Order"
        labelStyle={{ fontSize: '0.875rem', fontWeight: 600, color: '#334155' }}
      />
      <p style={{ fontSize: '0.75rem', color: '#64748b', margin: '0 0 8px' }}>
        {enabled
          ? 'Customers exceeding this number of physical sheets per order are asked to contact the shop instead of checking out.'
          : 'No limit active — customers can submit orders of any sheet count.'}
      </p>
      {enabled && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '0.5rem 0.75rem',
            }}
          >
            <label
              htmlFor={inputId}
              style={{ fontWeight: 500, fontSize: '0.8125rem', color: '#334155' }}
            >
              Max Sheets per Order:
            </label>
            <ControlledNumericInput
              id={inputId}
              inputRef={inputRef}
              allowDecimals={false}
              min={1}
              max={500}
              required
              disabled={disabled}
              aria-invalid={Boolean(error) || undefined}
              aria-describedby={describedBy}
              value={value}
              onChange={(nextVal) => onValueChange(String(nextVal))}
              className="sp-control sp-control--compact"
              style={{ maxWidth: '160px' }}
            />
          </div>
          <FieldErrorMessage id={errorId} error={error} />
        </div>
      )}
    </div>
  );
}
