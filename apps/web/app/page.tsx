'use client';

import React, { useEffect, useState } from 'react';
import { AuthResponse } from '@snapprint/contracts';
import { fetchCurrentUser, logoutOperator } from '../src/auth-client';
import { HomeLandingContent } from './components/home-landing-content';
import { buildHomeTopNav } from './components/home-nav-builder';
import { LegalModals } from './components/legal-modals';

export default function HomePage() {
  const [auth, setAuth] = useState<AuthResponse | null>(null);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);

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

  const topNav = buildHomeTopNav({
    auth,
    onLogout: handleLogout,
  });

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        backgroundColor: '#f8fafc',
      }}
    >
      <HomeLandingContent
        topNav={topNav}
        onOpenPrivacy={() => setShowPrivacyModal(true)}
        onOpenTerms={() => setShowTermsModal(true)}
      />
      <LegalModals
        showPrivacy={showPrivacyModal}
        showTerms={showTermsModal}
        onClosePrivacy={() => setShowPrivacyModal(false)}
        onCloseTerms={() => setShowTermsModal(false)}
      />
    </div>
  );
}
