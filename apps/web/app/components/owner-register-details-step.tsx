'use client';

import React from 'react';
import type { FieldErrorMap } from '../../src/form-validation';
import { CheckboxField, TextInputField } from './form';

export type OwnerRegisterFieldKey = 'name' | 'email' | 'terms' | 'privacy';

interface OwnerRegisterDetailsStepProps {
  name: string;
  setName: (v: string) => void;
  email: string;
  setEmail: (v: string) => void;
  termsAccepted: boolean;
  setTermsAccepted: (v: boolean) => void;
  privacyAccepted: boolean;
  setPrivacyAccepted: (v: boolean) => void;
  fieldErrors?: FieldErrorMap<OwnerRegisterFieldKey>;
  fieldRefs?: Partial<Record<OwnerRegisterFieldKey, React.RefObject<HTMLInputElement | null>>>;
  onClearFieldError?: (field: OwnerRegisterFieldKey) => void;
  isSubmitting: boolean;
  onSubmit: (e: React.FormEvent) => void;
}

export function OwnerRegisterDetailsStep({
  name,
  setName,
  email,
  setEmail,
  termsAccepted,
  setTermsAccepted,
  privacyAccepted,
  setPrivacyAccepted,
  fieldErrors = {},
  fieldRefs = {},
  onClearFieldError,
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
        onChange={(e) => {
          setName(e.target.value);
          onClearFieldError?.('name');
        }}
        error={fieldErrors.name}
        inputRef={fieldRefs.name}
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
        enterKeyHint="done"
        maxLength={255}
        value={email}
        onChange={(e) => {
          setEmail(e.target.value);
          onClearFieldError?.('email');
        }}
        error={fieldErrors.email}
        inputRef={fieldRefs.email}
        required
        disabled={isSubmitting}
        placeholder="owner@printshop.com"
        inputClassName="portal-auth-input"
      />
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
        <CheckboxField
          id="reg-terms"
          label="I agree to the Terms of Service"
          checked={termsAccepted}
          disabled={isSubmitting}
          onChange={(e) => {
            setTermsAccepted(e.target.checked);
            onClearFieldError?.('terms');
          }}
          error={fieldErrors.terms}
          inputRef={fieldRefs.terms}
          rowClassName="portal-auth-check-row"
        />
        <CheckboxField
          id="reg-privacy"
          label="I agree to the Privacy Policy"
          checked={privacyAccepted}
          disabled={isSubmitting}
          onChange={(e) => {
            setPrivacyAccepted(e.target.checked);
            onClearFieldError?.('privacy');
          }}
          error={fieldErrors.privacy}
          inputRef={fieldRefs.privacy}
          rowClassName="portal-auth-check-row"
        />
      </div>
      <button type="submit" disabled={isSubmitting} className="portal-auth-primary-btn">
        {isSubmitting ? 'Sending Code...' : 'Send Verification Code'}
      </button>
    </form>
  );
}
