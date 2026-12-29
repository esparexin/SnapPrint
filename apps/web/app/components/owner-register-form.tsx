'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AuthResponse,
  CURRENT_PRIVACY_POLICY_VERSION,
  CURRENT_TERMS_VERSION,
  RequestOwnerRegistrationOtpRequestSchema,
} from '@snapprint/contracts';
import { requestOwnerRegistrationOtp, verifyOwnerRegistrationOtp } from '../../src/auth-client';
import {
  type FieldErrorMap,
  extractFormApiError,
  focusFirstInvalidField,
  validateWithSchema,
} from '../../src/form-validation';
import { extractAuthFormError, useOtpStep } from '../hooks/use-otp-step';
import { OtpInputStep } from './otp-input-step';
import { OwnerAuthShell } from './owner-auth-shell';
import {
  OwnerRegisterDetailsStep,
  type OwnerRegisterFieldKey,
} from './owner-register-details-step';

interface OwnerRegisterFormProps {
  initialEmail?: string;
  onSuccess: (auth: AuthResponse) => void;
  onSwitchToLogin: () => void;
}

const REG_FIELD_ORDER: readonly OwnerRegisterFieldKey[] = ['name', 'email', 'terms', 'privacy'];

export function OwnerRegisterForm({
  initialEmail,
  onSuccess,
  onSwitchToLogin,
}: OwnerRegisterFormProps) {
  const [step, setStep] = useState<'details' | 'otp'>('details');
  const [name, setName] = useState('');
  const [email, setEmail] = useState(initialEmail || '');
  const [termsAccepted, setTermsAccepted] = useState(true);
  const [privacyAccepted, setPrivacyAccepted] = useState(true);
  const [fieldErrors, setFieldErrors] = useState<FieldErrorMap<OwnerRegisterFieldKey>>({});
  const nameRef = useRef<HTMLInputElement | null>(null);
  const emailRef = useRef<HTMLInputElement | null>(null);
  const termsRef = useRef<HTMLInputElement | null>(null);
  const privacyRef = useRef<HTMLInputElement | null>(null);
  const fieldRefs = { name: nameRef, email: emailRef, terms: termsRef, privacy: privacyRef };
  const otp = useOtpStep();

  useEffect(() => {
    if (initialEmail) {
      setEmail(initialEmail);
      setFieldErrors((prev) => ({ ...prev, email: undefined }));
    }
  }, [initialEmail]);

  const clearFieldError = (field: OwnerRegisterFieldKey) => {
    setFieldErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
  };

  const buildPayload = () => ({
    name,
    email,
    termsAccepted,
    privacyPolicyAccepted: privacyAccepted,
    termsVersion: CURRENT_TERMS_VERSION,
    privacyVersion: CURRENT_PRIVACY_POLICY_VERSION,
  });

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.isSubmitting) return;
    otp.setErrorMessage(null);

    const validated = validateWithSchema(RequestOwnerRegistrationOtpRequestSchema, buildPayload(), {
      name: 'name',
      email: 'email',
      termsAccepted: 'terms',
      privacyPolicyAccepted: 'privacy',
    });
    const nextErrors: FieldErrorMap<OwnerRegisterFieldKey> = validated.ok
      ? {}
      : { ...validated.fieldErrors };
    if (!termsAccepted) nextErrors.terms = 'Please accept the Terms of Service.';
    if (!privacyAccepted) nextErrors.privacy = 'Please accept the Privacy Policy.';

    if (!validated.ok || Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      if (!validated.ok && validated.formError) otp.setErrorMessage(validated.formError);
      focusFirstInvalidField(REG_FIELD_ORDER, nextErrors, fieldRefs);
      return;
    }

    setFieldErrors({});
    otp.setIsSubmitting(true);
    try {
      const res = await requestOwnerRegistrationOtp(validated.data);
      otp.setCooldown(res.retryAfterSeconds);
      setStep('otp');
    } catch (err) {
      const mapped = extractFormApiError(err, 'Registration request failed.', {
        fieldMap: {
          name: 'name',
          email: 'email',
          termsAccepted: 'terms',
          privacyPolicyAccepted: 'privacy',
        },
      });
      if (Object.keys(mapped.fieldErrors).length > 0) {
        setFieldErrors(mapped.fieldErrors);
        focusFirstInvalidField(REG_FIELD_ORDER, mapped.fieldErrors, fieldRefs);
      }
      if (mapped.formError) otp.setErrorMessage(mapped.formError);
    } finally {
      otp.setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    await otp.verifyWithOtp(
      (code) => verifyOwnerRegistrationOtp({ email, code }),
      onSuccess,
      'Verification failed.'
    );
  };

  const handleResend = async () => {
    if (otp.cooldown > 0 || otp.isSubmitting) return;
    otp.setIsSubmitting(true);
    otp.setErrorMessage(null);
    otp.setOtpError(null);
    try {
      const res = await requestOwnerRegistrationOtp(
        RequestOwnerRegistrationOtpRequestSchema.parse(buildPayload())
      );
      otp.setCooldown(res.retryAfterSeconds);
    } catch (err) {
      otp.setErrorMessage(extractAuthFormError(err, 'Failed to resend code.'));
    } finally {
      otp.setIsSubmitting(false);
    }
  };

  const resetToDetails = () => {
    setStep('details');
    setFieldErrors({});
    otp.resetOtpState();
  };

  return (
    <OwnerAuthShell
      title="Shop Registration"
      subtitle={
        initialEmail
          ? 'No account was found for this email. Complete registration to get started.'
          : 'Create a verified owner account for your Xerox shop or print store.'
      }
      otpStatus={
        step === 'otp'
          ? {
              prefix: 'Verification requested for',
              email,
              editLabel: 'Edit registration details',
              onEdit: resetToDetails,
            }
          : undefined
      }
      errorMessage={otp.errorMessage}
      footerPrompt="Already registered?"
      footerActionLabel="Sign In"
      onFooterAction={onSwitchToLogin}
    >
      {step === 'details' ? (
        <OwnerRegisterDetailsStep
          name={name}
          setName={setName}
          email={email}
          setEmail={setEmail}
          termsAccepted={termsAccepted}
          setTermsAccepted={setTermsAccepted}
          privacyAccepted={privacyAccepted}
          setPrivacyAccepted={setPrivacyAccepted}
          fieldErrors={fieldErrors}
          fieldRefs={fieldRefs}
          onClearFieldError={clearFieldError}
          isSubmitting={otp.isSubmitting}
          onSubmit={handleRequestOtp}
        />
      ) : (
        <OtpInputStep
          otpCode={otp.otpCode}
          onOtpCodeChange={otp.setOtpCode}
          error={otp.otpError}
          inputRef={otp.otpInputRef}
          onSubmit={handleVerifyOtp}
          onBack={resetToDetails}
          onResend={handleResend}
          cooldown={otp.cooldown}
          isSubmitting={otp.isSubmitting}
          submitLabel="Verify & Complete Registration"
          hideBack
        />
      )}
    </OwnerAuthShell>
  );
}
