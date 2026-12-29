'use client';

import { useEffect, useRef, useState } from 'react';
import { AuthResponse, OTP_LENGTH, OtpCode, OtpCodeSchema, z } from '@snapprint/contracts';
import { AuthApiError } from '../../src/auth-client';
import { focusFirstInvalidField } from '../../src/form-validation';

export function extractAuthFormError(err: unknown, fallback: string): string {
  if (err instanceof AuthApiError) return err.message;
  if (err instanceof z.ZodError) return err.issues[0]?.message || 'Invalid form input.';
  return fallback;
}

function isOtpFieldFailure(err: unknown): boolean {
  if (!(err instanceof AuthApiError)) return false;
  if (err.code && /OTP|EXPIRED|INVALID_CODE/i.test(err.code)) return true;
  if (err.statusCode >= 500 || err.statusCode === 429) return false;
  return /otp|verification code|expired|invalid code|incorrect code/i.test(err.message);
}

export function useOtpStep() {
  const [otpCode, setOtpCodeState] = useState('');
  const [otpError, setOtpError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const otpInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown((c) => c - 1), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const setOtpCode = (next: string) => {
    setOtpCodeState(next);
    if (otpError) setOtpError(null);
  };

  const resetOtpState = () => {
    setOtpCodeState('');
    setOtpError(null);
    setErrorMessage(null);
  };

  const focusOtpInput = (message: string) => {
    focusFirstInvalidField(['otp'], { otp: message }, { otp: otpInputRef });
  };

  const verifyWithOtp = async (
    verifyRequest: (code: OtpCode) => Promise<AuthResponse>,
    onSuccess: (auth: AuthResponse) => void,
    fallbackError: string
  ) => {
    if (isSubmitting) return;
    setErrorMessage(null);
    setOtpError(null);

    const parsedCode = OtpCodeSchema.safeParse(otpCode);
    if (!parsedCode.success) {
      const msg = `Please enter a valid ${OTP_LENGTH}-digit verification code.`;
      setOtpError(msg);
      focusOtpInput(msg);
      return;
    }

    setIsSubmitting(true);
    try {
      const auth = await verifyRequest(parsedCode.data);
      onSuccess(auth);
    } catch (err) {
      const extracted = extractAuthFormError(err, fallbackError);
      if (isOtpFieldFailure(err)) {
        const msg =
          err instanceof AuthApiError &&
          (err.code?.includes('EXPIRED') || /expired/i.test(extracted))
            ? `${extracted} Please request a new code below.`
            : extracted;
        setOtpError(msg);
        focusOtpInput(msg);
      } else {
        setErrorMessage(extracted);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    otpCode,
    setOtpCode,
    otpError,
    setOtpError,
    otpInputRef,
    isSubmitting,
    setIsSubmitting,
    errorMessage,
    setErrorMessage,
    cooldown,
    setCooldown,
    resetOtpState,
    verifyWithOtp,
  };
}
