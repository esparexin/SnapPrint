'use client';

import React from 'react';
import { CheckboxField, MobileNumberInput, TextInputField } from './form';

interface OwnerRegisterDetailsStepProps {
  name: string;
  setName: (v: string) => void;
  email: string;
  setEmail: (v: string) => void;
  phone: string;
  setPhone: (v: string) => void;
  termsAccepted: boolean;
  setTermsAccepted: (v: boolean) => void;
  privacyAccepted: boolean;
  setPrivacyAccepted: (v: boolean) => void;
  isSubmitting: boolean;
  onSubmit: (e: React.FormEvent) => void;
}

export function OwnerRegisterDetailsStep({
  name,
  setName,
  email,
  setEmail,
  phone,
  setPhone,
  termsAccepted,
  setTermsAccepted,
  privacyAccepted,
  setPrivacyAccepted,
  isSubmitting,
  onSubmit,
}: OwnerRegisterDetailsStepProps) {
  return (
    <form
      onSubmit={onSubmit}
      noValidate
      style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}
    >
      <TextInputField
        id="reg-name"
        type="text"
        label="Your Full Name"
        autoComplete="name"
        enterKeyHint="next"
        maxLength={120}
        value={name}
        onChange={(e) => setName(e.target.value)}
        required
        disabled={isSubmitting}
        placeholder="e.g. Rajesh Kumar"
        inputClassName="portal-auth-input"
      />
      <TextInputField
        id="reg-email"
        type="email"
        label="Business Email"
        inputMode="email"
        autoComplete="email"
        enterKeyHint="next"
        maxLength={255}
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
        disabled={isSubmitting}
        placeholder="owner@printshop.com"
        inputClassName="portal-auth-input"
      />
      <MobileNumberInput
        id="reg-phone"
        label="Mobile Number"
        required
        disabled={isSubmitting}
        value={phone}
        onChange={setPhone}
        enterKeyHint="done"
      />
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.125rem' }}>
        <CheckboxField
          id="reg-terms"
          label="I agree to the Terms of Service"
          checked={termsAccepted}
          disabled={isSubmitting}
          onChange={(e) => setTermsAccepted(e.target.checked)}
          rowClassName="portal-auth-check-row"
        />
        <CheckboxField
          id="reg-privacy"
          label="I agree to the Privacy Policy"
          checked={privacyAccepted}
          disabled={isSubmitting}
          onChange={(e) => setPrivacyAccepted(e.target.checked)}
          rowClassName="portal-auth-check-row"
        />
      </div>
      <button type="submit" disabled={isSubmitting} className="portal-auth-primary-btn">
        {isSubmitting ? 'Sending Code...' : 'Send Verification Code'}
      </button>
    </form>
  );
}
