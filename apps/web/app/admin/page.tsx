'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AuthResponse } from '@snapprint/contracts';
import { AuthApiError, fetchCurrentUser, signOutToHome } from '../../src/auth-client';
import { subscribeOperatorSessionExpired } from '../../src/request-environment';
import { resetAuthenticatedRequests } from '../../src/request-store';
import { FormAlert } from '../components/form';
import { adminLayoutStyles } from './admin-layout-styles';
import { AdminNoAdminCard } from './admin-no-admin-card';
import { AdminPortalView } from './admin-portal-view';

export default function PlatformAdminPage() {
  const [auth, setAuth] = useState<AuthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const loadSession = useCallback(async () => {
    setLoading(true);
    setSessionError(null);
    try {
      setAuth(await fetchCurrentUser());
    } catch (err) {
      setSessionError(err instanceof AuthApiError ? err.message : 'Unable to verify session.');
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
        setSessionError('Your session expired. Please sign in again.');
        return null;
      });
    });
  }, [loadSession]);

  const handleLogout = async () => {
    await signOutToHome().catch(() => {});
  };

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
    const expired = sessionError.toLowerCase().includes('expired');
    return (
      <div style={adminLayoutStyles.centeredScreen}>
        <div style={{ textAlign: 'center', maxWidth: '400px', padding: '1rem' }}>
          <FormAlert message={sessionError} style={{ textAlign: 'left', marginBottom: '1rem' }} />
          {expired ? (
            <a href="/portal" style={{ ...adminLayoutStyles.btnPrimary, textDecoration: 'none' }}>
              Sign In Again
            </a>
          ) : (
            <button
              type="button"
              onClick={() => void loadSession()}
              style={adminLayoutStyles.btnPrimary}
            >
              Retry Connection
            </button>
          )}
        </div>
      </div>
    );
  }

  const isPlatformAdmin = auth?.memberships.some(
    (m) => m.role === 'platform_admin' && m.status === 'active'
  );

  if (!auth || !isPlatformAdmin) {
    return (
      <div style={adminLayoutStyles.centeredScreen}>
        <AdminNoAdminCard />
      </div>
    );
  }

  return (
    <AdminPortalView
      auth={auth}
      onUserUpdated={(user) => setAuth((prev) => (prev ? { ...prev, user } : prev))}
      onLogout={handleLogout}
    />
  );
}
