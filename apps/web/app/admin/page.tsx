'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AuthResponse } from '@snapprint/contracts';
import { AuthApiError, fetchCurrentUser, signOutToHome } from '../../src/auth-client';
import { subscribeOperatorSessionExpired } from '../../src/request-environment';
import { resetAuthenticatedRequests } from '../../src/request-store';
import { type SessionErrorInfo, SessionErrorView } from '../components/session-error-view';
import { adminLayoutStyles } from './admin-layout-styles';
import { AdminNoAdminCard } from './admin-no-admin-card';
import { AdminPortalView } from './admin-portal-view';

export default function PlatformAdminPage() {
  const [auth, setAuth] = useState<AuthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState<SessionErrorInfo | null>(null);

  const loadSession = useCallback(async () => {
    setLoading(true);
    setSessionError(null);
    try {
      setAuth(await fetchCurrentUser());
    } catch (err) {
      setSessionError(
        err instanceof AuthApiError
          ? { message: err.message, statusCode: err.statusCode, code: err.code }
          : { message: 'Unable to verify session.', statusCode: 0, code: 'NETWORK_ERROR' }
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSession();
    return subscribeOperatorSessionExpired(() => {
      resetAuthenticatedRequests(false);
      setAuth((prev) => {
        if (!prev) return prev;
        setSessionError({
          message: 'Your session expired. Please sign in again.',
          statusCode: 401,
          code: 'SESSION_EXPIRED',
        });
        return null;
      });
    });
  }, [loadSession]);

  if (loading) {
    return (
      <div style={adminLayoutStyles.centeredScreen}>
        <div style={{ textAlign: 'center' }}>
          <div style={adminLayoutStyles.spinner} />
        </div>
      </div>
    );
  }

  if (!auth && sessionError) {
    return (
      <SessionErrorView
        surface="admin"
        sessionError={sessionError}
        retryLabel="Retry Connection"
        onRetry={() => void loadSession()}
      />
    );
  }

  const isPlatformAdmin = auth?.memberships.some(
    (m) => m.role === 'platform_admin' && m.status === 'active'
  );

  if (!auth || !isPlatformAdmin) return <AdminNoAdminCard />;

  return (
    <AdminPortalView
      auth={auth}
      onUserUpdated={(user) => setAuth((prev) => (prev ? { ...prev, user } : prev))}
      onLogout={() => void signOutToHome().catch(() => {})}
    />
  );
}
