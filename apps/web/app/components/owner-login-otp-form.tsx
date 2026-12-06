'use client';

import React, { useState } from 'react';
import { AuthResponse } from '@snapprint/contracts';
import { AuthApiError, requestOwnerLoginOtp, verifyOwnerLoginOtp } from '../../src/auth-client';
import { extractAuthFormError, useOtpStep } from '../hooks/use-otp-step';
import { OtpInputStep } from './otp-input-step';
import { OwnerAuthShell } from './owner-auth-shell';
import { OwnerLoginEmailStep } from './owner-login-email-step';
import { ownerLoginOtpStyles as s } from './owner-login-otp-styles';

interface OwnerLoginOtpFormProps {
  onSuccess: (auth: AuthResponse) => void;
  onSwitchToPasswordLogin?: () => void;
  onSwitchToRegister: (prefilledEmail?: string) => void;
}

export function OwnerLoginOtpForm({ onSuccess, onSwitchToRegister }: OwnerLoginOtpFormProps) {
  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [email, setEmail] = useState('');
  const [isUnregistered, setIsUnregistered] = useState(false);
  const otp = useOtpStep();

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.isSubmitting) return;
    otp.setErrorMessage(null);
    setIsUnregistered(false);

    otp.setIsSubmitting(true);
    try {
      const res = await requestOwnerLoginOtp({ email });
      otp.setCooldown(res.retryAfterSeconds);
      setStep('otp');
    } catch (err) {
      if (
        err instanceof AuthApiError &&
        (err.code === 'USER_NOT_REGISTERED' || err.statusCode === 404)
      ) {
        setIsUnregistered(true);
        onSwitchToRegister(email);
        return;
      }
      otp.setErrorMessage(extractAuthFormError(err, 'Login request failed.'));
    } finally {
      otp.setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    await otp.verifyWithOtp(
      (code) => verifyOwnerLoginOtp({ email, code }),
      onSuccess,
      'Invalid verification code.'
    );
  };

  const handleResend = async () => {
    if (otp.cooldown > 0 || otp.isSubmitting) return;
    otp.setIsSubmitting(true);
    otp.setErrorMessage(null);
    try {
      const res = await requestOwnerLoginOtp({ email });
      otp.setCooldown(res.retryAfterSeconds);
    } catch (err) {
      otp.setErrorMessage(extractAuthFormError(err, 'Failed to resend code.'));
    } finally {
      otp.setIsSubmitting(false);
    }
  };

  const resetToEmail = () => {
    setStep('email');
    otp.resetOtpState();
    setIsUnregistered(false);
  };

  return (
    <OwnerAuthShell
      title="OTP Sign In"
      subtitle="Sign in with a one-time verification code sent to your email."
      otpStatus={
        step === 'otp'
          ? {
              prefix: 'OTP sent to',
              email,
              editLabel: 'Edit email',
              onEdit: resetToEmail,
            }
          : undefined
      }
      errorMessage={otp.errorMessage}
      errorExtra={
        isUnregistered ? (
          <div style={{ marginTop: '0.5rem' }}>
            <button type="button" onClick={() => onSwitchToRegister(email)} style={s.registerLink}>
              Register your shop now →
            </button>
          </div>
        ) : undefined
      }
      footerPrompt="New print store?"
      footerActionLabel="Register"
      onFooterAction={() => onSwitchToRegister(email)}
    >
      {step === 'email' ? (
        <OwnerLoginEmailStep
          email={email}
          isSubmitting={otp.isSubmitting}
          onEmailChange={setEmail}
          onSubmit={handleRequestOtp}
        />
      ) : (
        <OtpInputStep
          otpCode={otp.otpCode}
          onOtpCodeChange={otp.setOtpCode}
          onSubmit={handleVerifyOtp}
          onBack={resetToEmail}
          onResend={handleResend}
          cooldown={otp.cooldown}
          isSubmitting={otp.isSubmitting}
          submitLabel="Sign In with Code"
          hideBack
        />
      )}
    </OwnerAuthShell>
  );
}
