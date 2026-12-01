'use client';

import { useEffect, useState } from 'react';
import { AuthResponse } from '@snapprint/contracts';
import { AuthApiError, fetchCurrentUser, signOutToHome } from '../../src/auth-client';
import { isActivePlatformAdmin } from '../../src/studio-authorization';

export function useOperatorSession(onAuthChange?: (auth: AuthResponse | null) => void) {
  const [auth, setAuth] = useState<AuthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [logoutLoading, setLogoutLoading] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const handleAuthSuccess = (user: AuthResponse) => {
    if (isActivePlatformAdmin(user) && typeof window !== 'undefined') {
      setLoading(true);
      window.location.replace('/admin');
      return;
    }
    setAuth(user);
    setErrorBanner(null);
    onAuthChange?.(user);
  };

  useEffect(() => {
    let mounted = true;
    fetchCurrentUser()
      .then((user) => {
        if (mounted && user) {
          handleAuthSuccess(user);
        }
      })
      .catch(
        (err) =>
          mounted &&
          setErrorBanner(err instanceof AuthApiError ? err.message : 'Session verification failed.')
      )
      .finally(() => mounted && setLoading(false));
    return () => {
      mounted = false;
    };
  }, []);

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
    handleAuthSuccess,
    handleLogout,
  };
}
