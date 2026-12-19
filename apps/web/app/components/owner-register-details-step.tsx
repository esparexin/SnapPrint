'use client';

import React from 'react';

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
    <form onSubmit={onSubmit} noValidate>
      <div style={{ marginBottom: '0.875rem' }}>
        <label htmlFor="reg-name" className="portal-auth-label">
          Your Full Name
        </label>
        <input
          id="reg-name"
          type="text"
          autoComplete="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          disabled={isSubmitting}
          placeholder="e.g. Rajesh Kumar"
          className="portal-auth-input"
        />
      </div>
      <div style={{ marginBottom: '0.875rem' }}>
        <label htmlFor="reg-email" className="portal-auth-label">
          Business Email
        </label>
        <input
          id="reg-email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          disabled={isSubmitting}
          placeholder="owner@printshop.com"
          className="portal-auth-input"
        />
      </div>
      <div style={{ marginBottom: '0.875rem' }}>
        <label htmlFor="reg-phone" className="portal-auth-label">
          Mobile Number
        </label>
        <div className="portal-auth-phone-row">
          <span className="portal-auth-phone-prefix">+91</span>
          <input
            id="reg-phone"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            pattern="[0-9]*"
            maxLength={10}
            value={phone}
            onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
            required
            disabled={isSubmitting}
            placeholder="9876512340"
            className="portal-auth-input portal-auth-phone-input"
          />
        </div>
      </div>
      <div style={{ marginBottom: '0.25rem' }}>
        <label htmlFor="reg-terms" className="portal-auth-check-row">
          <input
            id="reg-terms"
            type="checkbox"
            checked={termsAccepted}
            onChange={(e) => setTermsAccepted(e.target.checked)}
            className="portal-auth-checkbox"
          />
          <span>I agree to the Terms of Service</span>
        </label>
      </div>
      <div style={{ marginBottom: '0.875rem' }}>
        <label htmlFor="reg-privacy" className="portal-auth-check-row">
          <input
            id="reg-privacy"
            type="checkbox"
            checked={privacyAccepted}
            onChange={(e) => setPrivacyAccepted(e.target.checked)}
            className="portal-auth-checkbox"
          />
          <span>I agree to the Privacy Policy</span>
        </label>
      </div>
      <button type="submit" disabled={isSubmitting} className="portal-auth-primary-btn">
        {isSubmitting ? 'Sending Code...' : 'Send Verification Code'}
      </button>
    </form>
  );
}
