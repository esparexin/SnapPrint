'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AuthResponse } from '@snapprint/contracts';
import { AuthApiError, fetchCurrentUser, signOutToHome } from '../../src/auth-client';
import { isActivePlatformAdmin } from '../../src/studio-authorization';

export function useOperatorSession(onAuthChange?: (auth: AuthResponse | null) => void) {
  const [auth, setAuth] = useState<AuthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [logoutLoading, setLogoutLoading] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  const handleAuthSuccess = useCallback(
    (user: AuthResponse) => {
      if (isActivePlatformAdmin(user) && typeof window !== 'undefined') {
        setLoading(true);
        window.location.replace('/admin');
        return;
      }
      setAuth(user);
      setErrorBanner(null);
      setSessionError(null);
      onAuthChange?.(user);
    },
    [onAuthChange]
  );

  const verifySession = useCallback(async () => {
    setLoading(true);
    setSessionError(null);
    try {
      const user = await fetchCurrentUser();
      if (!mountedRef.current) return;
      if (user) {
        handleAuthSuccess(user);
      } else {
        setAuth(null);
        onAuthChange?.(null);
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setSessionError(
        err instanceof AuthApiError ? err.message : 'Unable to reach authentication server.'
      );
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [handleAuthSuccess, onAuthChange]);

  useEffect(() => {
    mountedRef.current = true;
    void verifySession();
    return () => {
      mountedRef.current = false;
    };
  }, [verifySession]);

  const handleLogout = async () => {
    if (logoutLoading) return;
    setLogoutLoading(true);
    setErrorBanner(null);
    signOutToHome()
      .catch((err) =>
        setErrorBanner(err instanceof AuthApiError ? err.message : 'Logout encountered an error.')
      )
      .finally(() => setLogoutLoading(false));
  };

  return {
    auth,
    setAuth,
    loading,
    logoutLoading,
    errorBanner,
    sessionError,
    retrySessionCheck: () => void verifySession(),
    handleAuthSuccess,
    handleLogout,
  };
}
