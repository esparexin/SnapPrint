'use client';

import React from 'react';
import { AuthResponse } from '@snapprint/contracts';
import { FormAlert } from './form';
import { portalStyles } from './operator-portal-styles';
import { PortalUnauthenticated } from './portal-unauthenticated';

interface OperatorPortalStatusProps {
  loading: boolean;
  sessionError: string | null;
  errorBanner: string | null;
  initialMode: 'email_otp' | 'register';
  onRetry: () => void;
  onAuthSuccess: (auth: AuthResponse) => void;
}

export function OperatorPortalStatus({
  loading,
  sessionError,
  errorBanner,
  initialMode,
  onRetry,
  onAuthSuccess,
}: OperatorPortalStatusProps) {
  if (loading) {
    return (
      <div role="status" style={portalStyles.loading}>
        <p style={{ fontSize: '1.125rem', color: '#4b5563' }}>Verifying operator session...</p>
      </div>
    );
  }
  if (sessionError) {
    return (
      <div className="portal-auth-card" style={{ textAlign: 'center' }}>
        <FormAlert message={sessionError} style={{ marginBottom: '1rem', textAlign: 'left' }} />
        <button type="button" onClick={onRetry} className="portal-auth-primary-btn">
          Retry Connection
        </button>
      </div>
    );
  }
  return (
    <PortalUnauthenticated
      initialMode={initialMode}
      errorBanner={errorBanner}
      onSuccess={onAuthSuccess}
    />
  );
}
