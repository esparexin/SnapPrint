'use client';

import { useEffect, useState } from 'react';
import { AuthResponse, OTP_LENGTH, OtpCode, OtpCodeSchema, z } from '@snapprint/contracts';
import { AuthApiError } from '../../src/auth-client';

export function extractAuthFormError(err: unknown, fallback: string): string {
  if (err instanceof AuthApiError) return err.message;
  if (err instanceof z.ZodError) return err.issues[0]?.message || 'Invalid form input.';
  return fallback;
}

export function useOtpStep() {
  const [otpCode, setOtpCode] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => setCooldown((c) => c - 1), 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const resetOtpState = () => {
    setOtpCode('');
    setErrorMessage(null);
  };

  const verifyWithOtp = async (
    verifyRequest: (code: OtpCode) => Promise<AuthResponse>,
    onSuccess: (auth: AuthResponse) => void,
    fallbackError: string
  ) => {
    if (isSubmitting) return;
    setErrorMessage(null);

    const parsedCode = OtpCodeSchema.safeParse(otpCode);
    if (!parsedCode.success) {
      setErrorMessage(`Please enter a valid ${OTP_LENGTH}-digit verification code.`);
      return;
    }

    setIsSubmitting(true);
    try {
      const auth = await verifyRequest(parsedCode.data);
      onSuccess(auth);
    } catch (err) {
      setErrorMessage(extractAuthFormError(err, fallbackError));
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    otpCode,
    setOtpCode,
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
