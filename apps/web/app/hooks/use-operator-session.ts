'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AuthResponse } from '@snapprint/contracts';
import { AuthApiError, fetchCurrentUser, signOutToHome } from '../../src/auth-client';
import { subscribeOperatorSessionExpired } from '../../src/request-environment';
import { resetAuthenticatedRequests } from '../../src/request-store';
import { isActivePlatformAdmin } from '../../src/studio-authorization';

export function useOperatorSession(onAuthChange?: (auth: AuthResponse | null) => void) {
  const [auth, setAuthState] = useState<AuthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [logoutLoading, setLogoutLoading] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const onAuthChangeRef = useRef(onAuthChange);
  const authRef = useRef<AuthResponse | null>(null);
  const sessionEpochRef = useRef(0);
  const redirectingRef = useRef(false);

  onAuthChangeRef.current = onAuthChange;
  authRef.current = auth;

  const setAuth = useCallback((next: AuthResponse | null) => {
    sessionEpochRef.current += 1;
    authRef.current = next;
    setAuthState(next);
  }, []);

  const applyAuthenticatedUser = useCallback((user: AuthResponse) => {
    if (isActivePlatformAdmin(user) && typeof window !== 'undefined') {
      redirectingRef.current = true;
      setLoading(true);
      window.location.replace('/admin');
      return;
    }
    authRef.current = user;
    setAuthState(user);
    setErrorBanner(null);
    setSessionError(null);
    onAuthChangeRef.current?.(user);
  }, []);

  const handleAuthSuccess = useCallback(
    (user: AuthResponse) => {
      sessionEpochRef.current += 1;
      applyAuthenticatedUser(user);
    },
    [applyAuthenticatedUser]
  );

  const verifySession = useCallback(async () => {
    const reqEpoch = ++sessionEpochRef.current;
    if (!authRef.current) setLoading(true);
    setSessionError(null);
    try {
      const user = await fetchCurrentUser();
      if (!mountedRef.current || reqEpoch !== sessionEpochRef.current) return;
      if (user) {
        applyAuthenticatedUser(user);
      } else {
        authRef.current = null;
        setAuthState(null);
        onAuthChangeRef.current?.(null);
      }
    } catch (err) {
      if (!mountedRef.current || reqEpoch !== sessionEpochRef.current) return;
      setSessionError(
        err instanceof AuthApiError ? err.message : 'Unable to reach authentication server.'
      );
    } finally {
      if (mountedRef.current && !redirectingRef.current && reqEpoch === sessionEpochRef.current) {
        setLoading(false);
      }
    }
  }, [applyAuthenticatedUser]);

  useEffect(() => {
    mountedRef.current = true;
    void verifySession();
    const unsubscribe = subscribeOperatorSessionExpired(() => {
      if (!mountedRef.current || !authRef.current) return;
      resetAuthenticatedRequests(false);
      sessionEpochRef.current += 1;
      authRef.current = null;
      setAuthState(null);
      setSessionError(null);
      setErrorBanner('Your session expired. Please sign in again.');
      onAuthChangeRef.current?.(null);
    });
    return () => {
      mountedRef.current = false;
      unsubscribe();
    };
  }, [verifySession]);

  const handleLogout = async () => {
    if (logoutLoading) return;
    sessionEpochRef.current += 1;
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
