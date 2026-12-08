'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AuthResponse } from '@snapprint/contracts';
import { AuthApiError, fetchCurrentUser, signOutToHome } from '../../src/auth-client';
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
    return (
      <div style={adminLayoutStyles.centeredScreen}>
        <div style={{ textAlign: 'center', maxWidth: '400px', padding: '1rem' }}>
          <div role="alert" style={adminLayoutStyles.errorBanner}>
            {sessionError}
          </div>
          <button
            type="button"
            onClick={() => void loadSession()}
            style={adminLayoutStyles.btnPrimary}
          >
            Retry Connection
          </button>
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
