'use client';

import React from 'react';
import { EmailChangeStep } from '../hooks/use-email-change';
import { FormAlert, TextInputField } from './form';
import { OtpInputStep } from './otp-input-step';
import { profileStyles } from './user-profile-styles';

export interface EmailChangeFlowProps {
  step: EmailChangeStep;
  maskedCurrentEmail: string;
  newEmail: string;
  setNewEmail: (email: string) => void;
  otpCode: string;
  setOtpCode: (code: string) => void;
  otpError?: string | null;
  newEmailError?: string | null;
  otpInputRef?: React.Ref<HTMLInputElement>;
  newEmailRef?: React.Ref<HTMLInputElement>;
  cooldown: number;
  submitting: boolean;
  error: string | null;
  warnings: string[];
  onResendCurrent: () => void;
  onVerifyCurrent: (e: React.FormEvent) => void;
  onSubmitNewEmail: (e: React.FormEvent) => void;
  onResendNew: () => void;
  onConfirmNew: (e: React.FormEvent) => void;
  onCancel: () => void;
  onReAuthenticate: () => void;
}

export function EmailChangeFlow(props: EmailChangeFlowProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <FormAlert message={props.error} />

      {props.step === 'verify_current' && (
        <div>
          <p style={profileStyles.subtext}>
            Enter the 6-digit code sent to your current login email{' '}
            <strong>{props.maskedCurrentEmail}</strong>.
          </p>
          <OtpInputStep
            otpCode={props.otpCode}
            onOtpCodeChange={props.setOtpCode}
            error={props.otpError}
            inputRef={props.otpInputRef}
            onSubmit={props.onVerifyCurrent}
            onBack={props.onCancel}
            onResend={props.onResendCurrent}
            cooldown={props.cooldown}
            isSubmitting={props.submitting}
            submitLabel="Verify Current Email"
            backLabel="Cancel"
          />
        </div>
      )}

      {props.step === 'enter_new' && (
        <form onSubmit={props.onSubmitNewEmail} noValidate>
          <p style={profileStyles.subtext}>
            Current email verified. Enter your new login email address.
          </p>
          <div style={{ marginBottom: '16px' }}>
            <TextInputField
              id="new-login-email"
              type="email"
              label="New Login Email"
              required
              autoFocus
              inputMode="email"
              autoComplete="email"
              enterKeyHint="done"
              maxLength={255}
              disabled={props.submitting}
              value={props.newEmail}
              onChange={(e) => props.setNewEmail(e.target.value)}
              error={props.newEmailError}
              inputRef={props.newEmailRef}
              placeholder="new-email@example.com"
            />
          </div>
          <div style={profileStyles.footerRow}>
            <button
              type="button"
              onClick={props.onCancel}
              disabled={props.submitting}
              style={profileStyles.cancelBtn}
            >
              Cancel
            </button>
            <button type="submit" disabled={props.submitting} style={profileStyles.saveBtn}>
              {props.submitting ? 'Sending...' : 'Send Verification Code'}
            </button>
          </div>
        </form>
      )}

      {props.step === 'verify_new' && (
        <div>
          <p style={profileStyles.subtext}>
            Enter the 6-digit code sent to <strong>{props.newEmail}</strong> to complete the change.
          </p>
          <OtpInputStep
            otpCode={props.otpCode}
            onOtpCodeChange={props.setOtpCode}
            error={props.otpError}
            inputRef={props.otpInputRef}
            onSubmit={props.onConfirmNew}
            onBack={props.onCancel}
            onResend={props.onResendNew}
            cooldown={props.cooldown}
            isSubmitting={props.submitting}
            submitLabel="Confirm Email Change"
            backLabel="Cancel"
          />
        </div>
      )}

      {props.step === 'completed' && (
        <div>
          <div role="status" style={profileStyles.successBox}>
            Your login email has been updated to <strong>{props.newEmail}</strong>. All active
            sessions have been signed out for security.
          </div>
          {props.warnings.length > 0 && (
            <p style={{ fontSize: '0.8125rem', color: '#92400e', margin: '0 0 12px' }}>
              {props.warnings.join(' ')}
            </p>
          )}
          <div style={profileStyles.footerRow}>
            <button type="button" onClick={props.onReAuthenticate} style={profileStyles.saveBtn}>
              Sign In with New Email
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
