'use client';

import React from 'react';
import {
  ACCEPTED_PAYMENT_MODE_OPTIONS,
  AcceptedPaymentMode,
  isPaymentModeSelectable,
} from '@snapprint/domain';

interface ShopPaymentMethodSelectorProps {
  mode: AcceptedPaymentMode;
  isRazorpayConfirmed: boolean;
  disabled?: boolean;
  onChange: (mode: AcceptedPaymentMode) => void;
}

export function ShopPaymentMethodSelector({
  mode,
  isRazorpayConfirmed,
  disabled = false,
  onChange,
}: ShopPaymentMethodSelectorProps) {
  return (
    <fieldset
      style={{
        border: '1px solid #e2e8f0',
        borderRadius: '0.5rem',
        padding: '0.875rem',
        margin: 0,
        backgroundColor: '#f8fafc',
      }}
    >
      <legend style={{ fontSize: '0.875rem', fontWeight: 700, color: '#0f172a', padding: '0 4px' }}>
        Accepted Payment Methods
      </legend>
      <div className="pm-mode-grid">
        {ACCEPTED_PAYMENT_MODE_OPTIONS.map((option) => {
          const selectable = isPaymentModeSelectable(option.mode, isRazorpayConfirmed);
          const inputId = `payment-mode-${option.mode}`;
          const isSelected = mode === option.mode;
          const isOptionDisabled = disabled || !selectable;
          const classes = [
            'pm-mode-btn',
            isSelected ? 'pm-mode-btn--selected' : '',
            !selectable ? 'pm-mode-btn--disabled' : '',
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <label
              key={option.mode}
              htmlFor={inputId}
              className={classes}
              style={{ cursor: isOptionDisabled ? 'not-allowed' : 'pointer' }}
            >
              <input
                id={inputId}
                type="radio"
                name="accepted-payment-mode"
                value={option.mode}
                checked={isSelected}
                disabled={isOptionDisabled}
                onChange={() => onChange(option.mode)}
                style={{ marginTop: '2px', width: '16px', height: '16px', flexShrink: 0 }}
              />
              <span style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
                <span style={{ fontSize: '0.875rem', fontWeight: 600, color: '#0f172a' }}>
                  {option.label}
                </span>
                <span style={{ fontSize: '0.75rem', color: '#475569', lineHeight: 1.3 }}>
                  {option.description}
                </span>
              </span>
            </label>
          );
        })}
      </div>
      {!isRazorpayConfirmed && (
        <p style={{ margin: '0.625rem 0 0', fontSize: '0.8125rem', color: '#475569' }}>
          Verify Razorpay credentials below to enable Online Only and Cash &amp; Online.
        </p>
      )}
    </fieldset>
  );
}
