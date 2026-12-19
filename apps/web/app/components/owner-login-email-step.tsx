'use client';

import React from 'react';

interface OwnerLoginEmailStepProps {
  email: string;
  isSubmitting: boolean;
  onEmailChange: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function OwnerLoginEmailStep({
  email,
  isSubmitting,
  onEmailChange,
  onSubmit,
}: OwnerLoginEmailStepProps) {
  return (
    <form onSubmit={onSubmit} noValidate>
      <div style={{ marginBottom: '1rem' }}>
        <label htmlFor="owner-email" className="portal-auth-label">
          Business Email
        </label>
        <input
          id="owner-email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={email}
          onChange={(e) => onEmailChange(e.target.value)}
          required
          disabled={isSubmitting}
          placeholder="owner@printshop.com"
          className="portal-auth-input"
        />
      </div>
      <button type="submit" disabled={isSubmitting} className="portal-auth-primary-btn">
        {isSubmitting ? 'Sending Code...' : 'Send Login Code'}
      </button>
    </form>
  );
}
