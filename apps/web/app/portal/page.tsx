'use client';

import React, { useCallback, useRef, useState } from 'react';
import { AuthResponse } from '@snapprint/contracts';
import { OperatorPortal } from '../components/operator-portal';
import { portalStyles } from '../components/operator-portal-styles';
import { PortalPwaBanner } from '../components/portal-pwa-banner';
import { PortalTopbar } from '../components/portal-topbar';
import { usePortalPageState } from '../hooks/use-portal-page';
import { useStudioOrderAcceptance } from '../hooks/use-studio-order-acceptance';
import type { NavGuardFn } from '../hooks/use-unsaved-changes-guard';

export default function PortalPage() {
  const s = usePortalPageState();
  const [menuSignal, setMenuSignal] = useState(0);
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
  const handleBrandNavigate = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (!navGuardRef.current) return;
    e.preventDefault();
    navGuardRef.current(() => window.location.assign('/'));
  };

  return (
    <div style={{ minHeight: '100dvh', backgroundColor: '#f8fafc', color: '#0f172a' }}>
      {/* Topbar actions: PC Agent pairing and Sign Out (signOutToHome) */}
      <PortalTopbar
        isAuthenticated={s.isAuthenticated}
        canPair={s.studioReady.canPair}
        isBound={s.studioReady.isBound}
        isAcceptingOrders={orderToggle.isAcceptingOrders}
        ordersToggleLoading={orderToggle.toggling}
        signingOut={s.signingOut}
        onBrandNavigate={handleBrandNavigate}
        onPairClick={() => s.setPairSignal((n) => n + 1)}
        onSignOut={() => guardRun(s.handleSignOut)}
        onToggleOrders={orderToggle.toggleAcceptingOrders}
        onOpenMenu={() => setMenuSignal((n) => n + 1)}
      />
      <main className="portal-container" style={{ paddingBlock: '1.25rem 2.5rem' }}>
        <PortalPwaBanner navGuardRef={navGuardRef} />
        {(s.signOutError || orderToggle.toggleError) && (
          <div role="alert" style={portalStyles.alert}>
            {s.signOutError || orderToggle.toggleError}
          </div>
        )}
        <OperatorPortal
          initialMode={s.initialMode}
          hideHeaderSignOut
          openPairingSignal={s.pairSignal}
          openMenuSignal={menuSignal}
          orderAcceptance={{
            isAcceptingOrders: orderToggle.isAcceptingOrders,
            toggling: orderToggle.toggling,
            onToggle: orderToggle.toggleAcceptingOrders,
          }}
          onExternalSignOut={() => guardRun(s.handleSignOut)}
          externalSigningOut={s.signingOut}
          externalNavGuardRef={navGuardRef}
          onStudioReadyChange={handleStudioReadyChange}
          onAuthChange={handleAuthChange}
        />
      </main>
    </div>
  );
}
