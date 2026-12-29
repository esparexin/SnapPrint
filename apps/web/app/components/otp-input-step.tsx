'use client';

import React from 'react';
import { OTP_LENGTH } from '@snapprint/contracts';
import { TextInputField } from './form';

interface OtpInputStepProps {
  otpCode: string;
  onOtpCodeChange: (code: string) => void;
  error?: string | null;
  inputRef?: React.Ref<HTMLInputElement>;
  onSubmit: (e: React.FormEvent) => void;
  onBack: () => void;
  onResend: () => void;
  cooldown: number;
  isSubmitting: boolean;
  submitLabel: string;
  backLabel?: string;
  hideBack?: boolean;
}

export function OtpInputStep({
  otpCode,
  onOtpCodeChange,
  error,
  inputRef,
  onSubmit,
  onBack,
  onResend,
  cooldown,
  isSubmitting,
  submitLabel,
  backLabel = 'Edit',
  hideBack = false,
}: OtpInputStepProps) {
  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pastedDigits = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (!pastedDigits) return;
    e.preventDefault();
    onOtpCodeChange(pastedDigits);
  };

  return (
    <form onSubmit={onSubmit} noValidate>
      <div style={{ marginBottom: '1rem' }}>
        <TextInputField
          id="otp-code-input"
          type="text"
          label={`${OTP_LENGTH}-Digit Verification Code`}
          maxLength={OTP_LENGTH}
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="one-time-code"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="done"
          value={otpCode}
          onChange={(e) => onOtpCodeChange(e.target.value.replace(/\D/g, '').slice(0, OTP_LENGTH))}
          onPaste={handlePaste}
          required
          disabled={isSubmitting}
          autoFocus
          placeholder="123456"
          otp
          error={error}
          inputRef={inputRef}
          inputClassName="portal-auth-otp-input"
        />
      </div>
      <button
        type="submit"
        disabled={isSubmitting}
        className="portal-auth-primary-btn portal-auth-primary-btn--verify"
      >
        {isSubmitting ? 'Verifying...' : submitLabel}
      </button>
      <div
        style={{
          display: 'flex',
          justifyContent: hideBack ? 'flex-end' : 'space-between',
          alignItems: 'center',
          fontSize: '0.8125rem',
        }}
      >
        {!hideBack && (
          <button type="button" onClick={onBack} className="portal-auth-link-btn">
            {backLabel}
          </button>
        )}
        <button
          type="button"
          onClick={onResend}
          disabled={cooldown > 0 || isSubmitting}
          className="portal-auth-link-btn"
          style={{
            color: cooldown > 0 ? '#9ca3af' : '#2563eb',
            cursor: cooldown > 0 ? 'default' : 'pointer',
          }}
        >
          {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend Code'}
        </button>
      </div>
    </form>
  );
}
