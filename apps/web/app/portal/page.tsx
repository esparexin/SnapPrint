'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AuthResponse } from '@snapprint/contracts';
import { AuthApiError, signOutToHome } from '../../src/auth-client';
import { OperatorPortal } from '../components/operator-portal';
import { portalStyles } from '../components/operator-portal-styles';
import { PortalTopbarActions } from '../components/portal-topbar-actions';
import { useStudioOrderAcceptance } from '../hooks/use-studio-order-acceptance';

export default function PortalPage() {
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
  const orderToggle = useStudioOrderAcceptance(
    studioReady.canPair ? studioReady.studioId : undefined
  );

  useEffect(() => {
    const search = typeof window !== 'undefined' ? window.location.search : '';
    if (new URLSearchParams(search).get('action') === 'register') setInitialMode('register');
  }, []);
  const handleStudioReadyChange = useCallback((ready: boolean, bound?: boolean, id?: string) => {
    setStudioReady({ canPair: ready, isBound: Boolean(bound), studioId: ready ? id : undefined });
  }, []);
  const handleAuthChange = useCallback((u: AuthResponse | null) => {
    setIsAuthenticated(Boolean(u));
    if (!u) setStudioReady({ canPair: false, isBound: false, studioId: undefined });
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

  return (
    <div style={{ minHeight: '100dvh', backgroundColor: '#f8fafc', color: '#0f172a' }}>
      <header className="portal-topbar">
        <div className="portal-container portal-topbar-inner">
          <Link href="/" className="portal-brand-link">
            <img
              src="/favicon.png"
              alt="SnapPrint"
              style={{ width: '28px', height: '28px', borderRadius: '6px', display: 'block' }}
            />
            <span style={{ fontSize: '1.125rem', fontWeight: 700 }}>SnapPrint</span>
            <span className="portal-badge">Shop Portal</span>
          </Link>
          {isAuthenticated && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              {/* Topbar actions: PC Agent pairing and Sign Out */}
              <PortalTopbarActions
                canPair={studioReady.canPair}
                isBound={studioReady.isBound}
                onPairClick={() => setPairSignal((n) => n + 1)}
                onSignOut={handleSignOut}
                signingOut={signingOut}
                isAcceptingOrders={orderToggle.isAcceptingOrders}
                ordersToggleLoading={orderToggle.toggling}
                onToggleOrders={orderToggle.toggleAcceptingOrders}
              />
            </div>
          )}
        </div>
      </header>
      <main className="portal-container" style={{ paddingBlock: '1.25rem 2.5rem' }}>
        {(signOutError || orderToggle.toggleError) && (
          <div role="alert" style={portalStyles.alert}>
            {signOutError || orderToggle.toggleError}
          </div>
        )}
        <OperatorPortal
          initialMode={initialMode}
          hideHeaderSignOut
          openPairingSignal={pairSignal}
          onStudioReadyChange={handleStudioReadyChange}
          onAuthChange={handleAuthChange}
        />
      </main>
    </div>
  );
}
