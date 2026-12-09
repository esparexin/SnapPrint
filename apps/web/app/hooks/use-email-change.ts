'use client';

import { useEffect, useState } from 'react';
import { EmailSchema, OTP_LENGTH, OtpCodeSchema } from '@snapprint/contracts';
import { validateReplacementEmail } from '@snapprint/domain';
import {
  cancelEmailChange,
  confirmEmailChange,
  requestCurrentEmailChangeOtp,
  requestNewEmailChangeOtp,
  verifyCurrentEmailChangeOtp,
} from '../../src/user-profile-client';
import { extractAuthFormError } from './use-otp-step';

export type EmailChangeStep = 'idle' | 'verify_current' | 'enter_new' | 'verify_new' | 'completed';

export function useEmailChange(currentEmail: string) {
  const [step, setStep] = useState<EmailChangeStep>('idle');
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [maskedCurrentEmail, setMaskedCurrentEmail] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setInterval(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [cooldown]);

  const runAction = async (fallbackMsg: string, fn: () => Promise<void>) => {
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await fn();
    } catch (err) {
      setError(extractAuthFormError(err, fallbackMsg));
    } finally {
      setSubmitting(false);
    }
  };

  const reset = () => {
    setStep('idle');
    setChallengeId(null);
    setMaskedCurrentEmail('');
    setNewEmail('');
    setOtpCode('');
    setCooldown(0);
    setError(null);
    setWarnings([]);
  };

  const start = () =>
    runAction('Unable to send verification code.', async () => {
      const res = await requestCurrentEmailChangeOtp();
      setChallengeId(res.challengeId);
      setMaskedCurrentEmail(res.maskedCurrentEmail);
      setOtpCode('');
      setCooldown(res.retryAfterSeconds);
      setStep('verify_current');
    });

  const verifyCurrent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challengeId) return;
    const parsed = OtpCodeSchema.safeParse(otpCode);
    if (!parsed.success)
      return setError(`Please enter a valid ${OTP_LENGTH}-digit verification code.`);
    await runAction('Invalid or expired verification code.', async () => {
      await verifyCurrentEmailChangeOtp({ challengeId, code: parsed.data });
      setOtpCode('');
      setCooldown(0);
      setStep('enter_new');
    });
  };

  const sendNewOtp = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!challengeId) return;
    const parsedEmail = EmailSchema.safeParse(newEmail);
    if (!parsedEmail.success) return setError('Please enter a valid email address.');
    const diff = validateReplacementEmail(currentEmail, parsedEmail.data);
    if (!diff.valid) return setError(diff.message || 'New email must differ from current email.');
    await runAction('Unable to send code to new email.', async () => {
      const res = await requestNewEmailChangeOtp({ challengeId, newEmail: diff.normalizedEmail });
      setNewEmail(res.newEmail);
      setOtpCode('');
      setCooldown(res.retryAfterSeconds);
      setStep('verify_new');
    });
  };

  const confirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challengeId) return;
    const parsed = OtpCodeSchema.safeParse(otpCode);
    if (!parsed.success)
      return setError(`Please enter a valid ${OTP_LENGTH}-digit verification code.`);
    await runAction('Failed to update login email.', async () => {
      const res = await confirmEmailChange({ challengeId, newEmail, code: parsed.data });
      setWarnings(res.notificationWarnings ?? []);
      setStep('completed');
    });
  };

  const cancel = async () => {
    const id = challengeId;
    reset();
    if (id) await cancelEmailChange({ challengeId: id }).catch(() => {});
  };

  return {
    step,
    maskedCurrentEmail,
    newEmail,
    setNewEmail,
    otpCode,
    setOtpCode,
    cooldown,
    submitting,
    error,
    warnings,
    start,
    verifyCurrent,
    sendNewOtp,
    confirm,
    cancel,
  };
}
