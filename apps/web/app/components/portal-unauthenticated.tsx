'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { AuthResponse } from '@snapprint/contracts';
import { useMobileKeyboard } from '../hooks/use-mobile-keyboard';
import { OwnerLoginOtpForm } from './owner-login-otp-form';

const OwnerRegisterForm = dynamic(
  () => import('./owner-register-form').then((m) => m.OwnerRegisterForm),
  { ssr: false }
);

/**
 * ARCHITECTURAL RULE & SSOT:
 * SnapPrint exclusively uses passwordless Email OTP authentication for operators and owners.
 * Interactive password authentication is disabled across all user-facing flows.
 * DO NOT use or re-enable email + password authentication anywhere in user flows.
 */

interface PortalUnauthenticatedProps {
  errorBanner: string | null;
  onSuccess: (auth: AuthResponse) => void;
  initialMode?: 'email_otp' | 'register';
}

export function PortalUnauthenticated({
  errorBanner,
  onSuccess,
  initialMode = 'email_otp',
}: PortalUnauthenticatedProps) {
  useMobileKeyboard();
  const [authMode, setAuthMode] = useState<'email_otp' | 'register'>(initialMode);
  const [prefilledEmail, setPrefilledEmail] = useState('');

  useEffect(() => {
    setAuthMode(initialMode);
  }, [initialMode]);

  return (
    <div className="portal-auth-card">
      {errorBanner && (
        <div role="alert" className="portal-auth-alert">
          {errorBanner}
        </div>
      )}

      {authMode === 'register' ? (
        <OwnerRegisterForm
          initialEmail={prefilledEmail}
          onSuccess={onSuccess}
          onSwitchToLogin={() => setAuthMode('email_otp')}
        />
      ) : (
        <OwnerLoginOtpForm
          onSuccess={onSuccess}
          onSwitchToRegister={(email) => {
            if (email) setPrefilledEmail(email);
            setAuthMode('register');
          }}
        />
      )}
    </div>
  );
}
