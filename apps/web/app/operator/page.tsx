'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AuthResponse } from '@snapprint/contracts';
import { AuthApiError, fetchCurrentUser } from '../../src/auth-client';
import { adminLayoutStyles } from '../admin/admin-layout-styles';
import { OperatorNoOperatorCard } from './operator-no-operator-card';

export default function OperatorPage() {
  const [auth, setAuth] = useState<AuthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const loadSession = useCallback(async () => {
    setLoading(true);
    setSessionError(null);
    let redirecting = false;
    try {
      const user = await fetchCurrentUser();
      if (typeof window !== 'undefined' && user) {
        if (user.memberships.some((m) => m.role === 'platform_admin' && m.status === 'active')) {
          redirecting = true;
          window.location.replace('/admin');
          return;
        }
        if (
          user.memberships.some(
            (m) => (m.role === 'studio_owner' || m.role === 'studio_staff') && m.status === 'active'
          )
        ) {
          redirecting = true;
          window.location.replace('/portal');
          return;
        }
      }
      setAuth(user);
    } catch (err) {
      setSessionError(err instanceof AuthApiError ? err.message : 'Unable to verify session.');
    } finally {
      if (!redirecting) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSession();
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

  const isOperator = auth?.memberships.some(
    (m) => (m.role === 'studio_owner' || m.role === 'studio_staff') && m.status === 'active'
  );

  if (!auth || !isOperator) {
    return (
      <div style={adminLayoutStyles.centeredScreen}>
        <OperatorNoOperatorCard />
      </div>
    );
  }

  return (
    <div style={adminLayoutStyles.centeredScreen}>
      <div style={{ textAlign: 'center' }}>
        <div style={adminLayoutStyles.spinner} />
      </div>
    </div>
  );
}
