'use client';

import React, { useCallback, useRef } from 'react';
import Link from 'next/link';
import { AuthResponse } from '@snapprint/contracts';
import { OperatorPortal } from '../components/operator-portal';
import { portalStyles } from '../components/operator-portal-styles';
import { PortalTopbarActions } from '../components/portal-topbar-actions';
import { usePortalPageState } from '../hooks/use-portal-page';
import { useStudioOrderAcceptance } from '../hooks/use-studio-order-acceptance';
import type { NavGuardFn } from '../hooks/use-unsaved-changes-guard';

export default function PortalPage() {
  const s = usePortalPageState();
  const navGuardRef = useRef<NavGuardFn | null>(null);
  const guardRun = (run: () => void) => (navGuardRef.current ? navGuardRef.current(run) : run());
  const orderToggle = useStudioOrderAcceptance(
    s.studioReady.canPair ? s.studioReady.studioId : undefined
  );
  const handleStudioReadyChange = useCallback(
    (ready: boolean, bound?: boolean, id?: string) =>
      s.setStudioReady({
        canPair: ready,
        isBound: Boolean(bound),
        studioId: ready ? id : undefined,
      }),
    [s.setStudioReady]
  );
  const handleAuthChange = useCallback(
    (u: AuthResponse | null) => {
      s.setIsAuthenticated(Boolean(u));
      if (!u) s.setStudioReady({ canPair: false, isBound: false, studioId: undefined });
    },
    [s.setIsAuthenticated, s.setStudioReady]
  );

  return (
    <div style={{ minHeight: '100dvh', backgroundColor: '#f8fafc', color: '#0f172a' }}>
      <header className="portal-topbar">
        <div className="portal-container portal-topbar-inner">
          <Link
            href="/"
            className="portal-brand-link"
            onClick={(e) => {
              if (!navGuardRef.current) return;
              e.preventDefault();
              navGuardRef.current(() => window.location.assign('/'));
            }}
          >
            <img
              src="/favicon.png"
              alt="SnapPrint"
              style={{ width: '28px', height: '28px', borderRadius: '6px', display: 'block' }}
            />
            <span style={{ fontSize: '1.125rem', fontWeight: 700 }}>SnapPrint</span>
            <span className="portal-badge">Shop Portal</span>
          </Link>
          {s.isAuthenticated && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              {/* Topbar actions: PC Agent pairing and Sign Out (signOutToHome) */}
              <PortalTopbarActions
                canPair={s.studioReady.canPair}
                isBound={s.studioReady.isBound}
                onPairClick={() => s.setPairSignal((n) => n + 1)}
                onSignOut={() => guardRun(s.handleSignOut)}
                signingOut={s.signingOut}
                isAcceptingOrders={orderToggle.isAcceptingOrders}
                ordersToggleLoading={orderToggle.toggling}
                onToggleOrders={orderToggle.toggleAcceptingOrders}
              />
            </div>
          )}
        </div>
      </header>
      <main className="portal-container" style={{ paddingBlock: '1.25rem 2.5rem' }}>
        {(s.signOutError || orderToggle.toggleError) && (
          <div role="alert" style={portalStyles.alert}>
            {s.signOutError || orderToggle.toggleError}
          </div>
        )}
        <OperatorPortal
          initialMode={s.initialMode}
          hideHeaderSignOut
          openPairingSignal={s.pairSignal}
          externalNavGuardRef={navGuardRef}
          onStudioReadyChange={handleStudioReadyChange}
          onAuthChange={handleAuthChange}
        />
      </main>
    </div>
  );
}
