'use client';

import { useEffect, useRef, useState } from 'react';
import {
  cancelEmailChange,
  confirmEmailChange,
  requestCurrentEmailChangeOtp,
  requestNewEmailChangeOtp,
  verifyCurrentEmailChangeOtp,
} from '../../src/user-profile-client';
import {
  classifyEmailChangeError,
  focusEmailChangeField,
  INITIAL_EMAIL_CHANGE_FLOW,
  type EmailChangeFlowState,
  validateEmailChangeOtp,
  validateNewEmailChangeInput,
} from '../../src/user-profile-validation';
import { extractAuthFormError } from './use-otp-step';

export type EmailChangeStep = EmailChangeFlowState['step'];
const EMPTY_IN = {
  newEmail: '',
  otpCode: '',
  otpError: null as string | null,
  newEmailError: null as string | null,
};

export function useEmailChange(currentEmail: string) {
  const [flow, setFlow] = useState<EmailChangeFlowState>(INITIAL_EMAIL_CHANGE_FLOW);
  const [inputs, setInputs] = useState(EMPTY_IN);
  const [ui, setUi] = useState({ cooldown: 0, submitting: false, error: null as string | null });
  const otpInputRef = useRef<HTMLInputElement | null>(null);
  const newEmailRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (ui.cooldown <= 0) return;
    const t = setInterval(
      () => setUi((u) => ({ ...u, cooldown: Math.max(0, u.cooldown - 1) })),
      1000
    );
    return () => clearInterval(t);
  }, [ui.cooldown]);

  const runAction = async (
    fallback: string,
    target: 'otp' | 'email' | 'form',
    fn: () => Promise<void>
  ) => {
    if (ui.submitting) return;
    setUi((u) => ({ ...u, error: null, submitting: true }));
    setInputs((s) => ({ ...s, otpError: null, newEmailError: null }));
    try {
      await fn();
    } catch (err) {
      const res = classifyEmailChangeError(err, extractAuthFormError(err, fallback), target);
      if (res.field === 'form') setUi((u) => ({ ...u, error: res.text }));
      else {
        setInputs((s) =>
          res.field === 'otp' ? { ...s, otpError: res.text } : { ...s, newEmailError: res.text }
        );
        focusEmailChangeField(res.field, otpInputRef, newEmailRef);
      }
    } finally {
      setUi((u) => ({ ...u, submitting: false }));
    }
  };

  const submitOtp = (e: React.FormEvent, fallback: string, fn: (code: string) => Promise<void>) => {
    e.preventDefault();
    if (!flow.challengeId) return;
    const checked = validateEmailChangeOtp(inputs.otpCode);
    if (!checked.ok) {
      setInputs((s) => ({ ...s, otpError: checked.error }));
      return focusEmailChangeField('otp', otpInputRef, newEmailRef);
    }
    return runAction(fallback, 'otp', () => fn(checked.code));
  };

  return {
    ...flow,
    ...inputs,
    ...ui,
    otpInputRef,
    newEmailRef,
    setNewEmail: (newEmail: string) => setInputs((s) => ({ ...s, newEmail, newEmailError: null })),
    setOtpCode: (otpCode: string) => setInputs((s) => ({ ...s, otpCode, otpError: null })),
    start: () =>
      runAction('Unable to send verification code.', 'form', async () => {
        const res = await requestCurrentEmailChangeOtp();
        setFlow({
          ...INITIAL_EMAIL_CHANGE_FLOW,
          step: 'verify_current',
          challengeId: res.challengeId,
          maskedCurrentEmail: res.maskedCurrentEmail,
        });
        setInputs((s) => ({ ...s, otpCode: '' }));
        setUi((u) => ({ ...u, cooldown: res.retryAfterSeconds }));
      }),
    verifyCurrent: (e: React.FormEvent) =>
      submitOtp(e, 'Invalid or expired verification code.', async (code) => {
        await verifyCurrentEmailChangeOtp({ challengeId: flow.challengeId!, code });
        setInputs((s) => ({ ...s, otpCode: '' }));
        setUi((u) => ({ ...u, cooldown: 0 }));
        setFlow((f) => ({ ...f, step: 'enter_new' }));
      }),
    sendNewOtp: async (e?: React.FormEvent) => {
      e?.preventDefault();
      if (!flow.challengeId) return;
      const checked = validateNewEmailChangeInput(currentEmail, inputs.newEmail);
      if (!checked.ok) {
        setInputs((s) => ({ ...s, newEmailError: checked.error }));
        return focusEmailChangeField('email', otpInputRef, newEmailRef);
      }
      await runAction('Unable to send code to new email.', 'email', async () => {
        const res = await requestNewEmailChangeOtp({
          challengeId: flow.challengeId!,
          newEmail: checked.normalizedEmail,
        });
        setInputs((s) => ({ ...s, newEmail: res.newEmail, otpCode: '' }));
        setUi((u) => ({ ...u, cooldown: res.retryAfterSeconds }));
        setFlow((f) => ({ ...f, step: 'verify_new' }));
      });
    },
    confirm: (e: React.FormEvent) =>
      submitOtp(e, 'Failed to update login email.', async (code) => {
        const res = await confirmEmailChange({
          challengeId: flow.challengeId!,
          newEmail: inputs.newEmail,
          code,
        });
        setFlow((f) => ({ ...f, step: 'completed', warnings: res.notificationWarnings ?? [] }));
      }),
    cancel: async () => {
      const id = flow.challengeId;
      setFlow(INITIAL_EMAIL_CHANGE_FLOW);
      setInputs(EMPTY_IN);
      setUi({ cooldown: 0, submitting: false, error: null });
      if (id) await cancelEmailChange({ challengeId: id }).catch(() => {});
    },
  };
}
