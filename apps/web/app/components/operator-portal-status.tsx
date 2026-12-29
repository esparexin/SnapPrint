'use client';

import React from 'react';
import { AuthResponse } from '@snapprint/contracts';
import { portalStyles } from './operator-portal-styles';
import { PortalUnauthenticated } from './portal-unauthenticated';
import { SessionErrorView } from './session-error-view';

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
      <SessionErrorView
        embedded
        headingLevel="h2"
        surface="operator"
        sessionError={{ message: sessionError }}
        retryLabel="Retry Connection"
        onRetry={onRetry}
      />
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
