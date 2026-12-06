'use client';

import React, { useEffect, useState } from 'react';
import {
  AuthResponse,
  CURRENT_PRIVACY_POLICY_VERSION,
  CURRENT_TERMS_VERSION,
} from '@snapprint/contracts';
import { requestOwnerRegistrationOtp, verifyOwnerRegistrationOtp } from '../../src/auth-client';
import { formatIndianMobileE164, validateIndianMobile } from '../../src/mobile-validator';
import { extractAuthFormError, useOtpStep } from '../hooks/use-otp-step';
import { OtpInputStep } from './otp-input-step';
import { OwnerAuthShell } from './owner-auth-shell';
import { OwnerRegisterDetailsStep } from './owner-register-details-step';

interface OwnerRegisterFormProps {
  initialEmail?: string;
  onSuccess: (auth: AuthResponse) => void;
  onSwitchToLogin: () => void;
}

export function OwnerRegisterForm({
  initialEmail,
  onSuccess,
  onSwitchToLogin,
}: OwnerRegisterFormProps) {
  const [step, setStep] = useState<'details' | 'otp'>('details');
  const [name, setName] = useState('');
  const [email, setEmail] = useState(initialEmail || '');
  const [phone, setPhone] = useState('');
  const [termsAccepted, setTermsAccepted] = useState(true);
  const [privacyAccepted, setPrivacyAccepted] = useState(true);
  const [dispatchMessage, setDispatchMessage] = useState('');
  const otp = useOtpStep();

  useEffect(() => {
    if (initialEmail) {
      setEmail(initialEmail);
    }
  }, [initialEmail]);

  const sendRegistrationOtp = async () => {
    const formattedPhone = formatIndianMobileE164(phone);
    const res = await requestOwnerRegistrationOtp({
      name,
      email,
      phone: formattedPhone,
      termsAccepted: true,
      privacyPolicyAccepted: true,
      termsVersion: CURRENT_TERMS_VERSION,
      privacyVersion: CURRENT_PRIVACY_POLICY_VERSION,
    });
    setDispatchMessage(res.message);
    otp.setCooldown(res.retryAfterSeconds);
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.isSubmitting) return;
    otp.setErrorMessage(null);

    if (!termsAccepted || !privacyAccepted) {
      otp.setErrorMessage('Please accept the Terms of Service and Privacy Policy to register.');
      return;
    }

    const phoneError = validateIndianMobile(phone);
    if (phoneError) {
      otp.setErrorMessage(phoneError);
      return;
    }

    otp.setIsSubmitting(true);
    try {
      await sendRegistrationOtp();
      setStep('otp');
    } catch (err) {
      otp.setErrorMessage(extractAuthFormError(err, 'Registration request failed.'));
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
    try {
      await sendRegistrationOtp();
    } catch (err) {
      otp.setErrorMessage(extractAuthFormError(err, 'Failed to resend code.'));
    } finally {
      otp.setIsSubmitting(false);
    }
  };

  const resetToDetails = () => {
    setStep('details');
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
              securityNote: `${dispatchMessage} Check your inbox and enter the code if you receive one.`,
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
          phone={phone}
          setPhone={setPhone}
          termsAccepted={termsAccepted}
          setTermsAccepted={setTermsAccepted}
          privacyAccepted={privacyAccepted}
          setPrivacyAccepted={setPrivacyAccepted}
          isSubmitting={otp.isSubmitting}
          onSubmit={handleRequestOtp}
        />
      ) : (
        <OtpInputStep
          otpCode={otp.otpCode}
          onOtpCodeChange={otp.setOtpCode}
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
