'use client';

import React, { useRef, useState } from 'react';
import { AuthResponse, RequestOwnerLoginOtpRequestSchema } from '@snapprint/contracts';
import { AuthApiError, requestOwnerLoginOtp, verifyOwnerLoginOtp } from '../../src/auth-client';
import {
  extractFormApiError,
  focusFirstInvalidField,
  validateWithSchema,
} from '../../src/form-validation';
import { extractAuthFormError, useOtpStep } from '../hooks/use-otp-step';
import { OtpInputStep } from './otp-input-step';
import { OwnerAuthShell } from './owner-auth-shell';
import { OwnerLoginEmailStep } from './owner-login-email-step';

interface OwnerLoginOtpFormProps {
  onSuccess: (auth: AuthResponse) => void;
  onSwitchToPasswordLogin?: () => void;
  onSwitchToRegister: (prefilledEmail?: string) => void;
}

export function OwnerLoginOtpForm({ onSuccess, onSwitchToRegister }: OwnerLoginOtpFormProps) {
  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const emailRef = useRef<HTMLInputElement | null>(null);
  const otp = useOtpStep();

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.isSubmitting) return;
    otp.setErrorMessage(null);
    setEmailError(null);

    const validated = validateWithSchema(
      RequestOwnerLoginOtpRequestSchema,
      { email },
      { email: 'email' },
      'email'
    );
    if (!validated.ok) {
      setEmailError(validated.fieldErrors.email || validated.formError || 'Enter a valid email.');
      focusFirstInvalidField(['email'], { email: 'invalid' }, { email: emailRef });
      return;
    }

    otp.setIsSubmitting(true);
    try {
      setEmail(validated.data.email);
      const res = await requestOwnerLoginOtp(validated.data);
      otp.setCooldown(res.retryAfterSeconds);
      setStep('otp');
    } catch (err) {
      if (
        err instanceof AuthApiError &&
        (err.code === 'USER_NOT_REGISTERED' || err.statusCode === 404)
      ) {
        onSwitchToRegister(validated.data.email);
        return;
      }
      const mapped = extractFormApiError(err, 'Login request failed.', {
        fieldMap: { email: 'email' },
      });
      if (mapped.fieldErrors.email) {
        setEmailError(mapped.fieldErrors.email);
        focusFirstInvalidField(['email'], mapped.fieldErrors, { email: emailRef });
      } else {
        otp.setErrorMessage(mapped.formError || extractAuthFormError(err, 'Login request failed.'));
      }
    } finally {
      otp.setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const canonicalEmail = email.trim().toLowerCase();
    await otp.verifyWithOtp(
      (code) => verifyOwnerLoginOtp({ email: canonicalEmail, code }),
      onSuccess,
      'Invalid verification code.'
    );
  };

  const handleResend = async () => {
    if (otp.cooldown > 0 || otp.isSubmitting) return;
    otp.setIsSubmitting(true);
    otp.setErrorMessage(null);
    otp.setOtpError(null);
    try {
      const res = await requestOwnerLoginOtp({ email: email.trim().toLowerCase() });
      otp.setCooldown(res.retryAfterSeconds);
    } catch (err) {
      otp.setErrorMessage(extractAuthFormError(err, 'Failed to resend code.'));
    } finally {
      otp.setIsSubmitting(false);
    }
  };

  const resetToEmail = () => {
    setStep('email');
    setEmailError(null);
    otp.resetOtpState();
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
      footerPrompt="New print store?"
      footerActionLabel="Register"
      onFooterAction={() => onSwitchToRegister(email)}
    >
      {step === 'email' ? (
        <OwnerLoginEmailStep
          email={email}
          emailError={emailError}
          emailRef={emailRef}
          isSubmitting={otp.isSubmitting}
          onEmailChange={(value) => {
            setEmail(value);
            if (emailError) setEmailError(null);
          }}
          onSubmit={handleRequestOtp}
        />
      ) : (
        <OtpInputStep
          otpCode={otp.otpCode}
          onOtpCodeChange={otp.setOtpCode}
          error={otp.otpError}
          inputRef={otp.otpInputRef}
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
