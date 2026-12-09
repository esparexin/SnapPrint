'use client';

import { useEffect, useState } from 'react';
import { AuthApiError, signOutToHome } from '../../src/auth-client';

export function usePortalPageState() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [studioReady, setStudioReady] = useState({
    canPair: false,
    isBound: false,
    studioId: undefined as string | undefined,
  });
  const [pairSignal, setPairSignal] = useState(0);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const [initialMode, setInitialMode] = useState<'email_otp' | 'register'>('email_otp');

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('action') === 'register'
    ) {
      setInitialMode('register');
    }
  }, []);

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    setSignOutError(null);
    try {
      await signOutToHome();
      setIsAuthenticated(false);
    } catch (err) {
      setSignOutError(err instanceof AuthApiError ? err.message : 'Sign out encountered an error.');
    } finally {
      setSigningOut(false);
    }
  };

  return {
    isAuthenticated,
    setIsAuthenticated,
    studioReady,
    setStudioReady,
    pairSignal,
    setPairSignal,
    signingOut,
    signOutError,
    initialMode,
    handleSignOut,
  };
}
