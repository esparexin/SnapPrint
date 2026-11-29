'use client';

import React, { useEffect, useState } from 'react';
import { AuthResponse } from '@snapprint/contracts';
import { fetchCurrentUser, logoutOperator } from '../src/auth-client';
import { HomeLandingContent } from './components/home-landing-content';

export default function HomePage() {
  const [auth, setAuth] = useState<AuthResponse | null>(null);

  useEffect(() => {
    let mounted = true;
    const params =
      typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    if (params?.get('action') === 'register') {
      window.location.href = '/portal?action=register';
      return;
    }
    fetchCurrentUser()
      .then((user) => {
        if (!mounted) return;
        setAuth(user);
        const isSuper = user?.memberships.some(
          (m) => m.role === 'platform_admin' && m.status === 'active'
        );
        if (params?.get('action') === 'portal' || params?.get('portal') === 'open') {
          window.location.href = isSuper ? '/admin' : '/portal';
        }
      })
      .catch(() => {
        if (!mounted) return;
        setAuth(null);
        if (params?.get('action') === 'portal' || params?.get('portal') === 'open') {
          window.location.href = '/portal';
        }
      });
    return () => {
      mounted = false;
    };
  }, []);

  const handleLogout = async () => {
    await logoutOperator().catch(() => {});
    setAuth(null);
  };

  return <HomeLandingContent auth={auth} onLogout={handleLogout} />;
}
