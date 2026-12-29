'use client';

import React from 'react';
import { TextInputField } from './form';

interface OwnerLoginEmailStepProps {
  email: string;
  emailError?: string | null;
  emailRef?: React.Ref<HTMLInputElement>;
  isSubmitting: boolean;
  onEmailChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function OwnerLoginEmailStep({
  email,
  emailError,
  emailRef,
  isSubmitting,
  onEmailChange,
  onSubmit,
}: OwnerLoginEmailStepProps) {
  return (
    <form onSubmit={onSubmit} noValidate>
      <div style={{ marginBottom: '1rem' }}>
        <TextInputField
          id="owner-email"
          type="email"
          label="Business Email"
          inputMode="email"
          autoComplete="email"
          enterKeyHint="done"
          value={email}
          onChange={(e) => onEmailChange(e.target.value)}
          required
          disabled={isSubmitting}
          placeholder="owner@printshop.com"
          error={emailError}
          inputRef={emailRef}
          inputClassName="portal-auth-input"
        />
      </div>
      <button type="submit" disabled={isSubmitting} className="portal-auth-primary-btn">
        {isSubmitting ? 'Sending Code...' : 'Send Login Code'}
      </button>
    </form>
  );
}
