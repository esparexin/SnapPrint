'use client';

import React from 'react';
import Link from 'next/link';
import { useOnlineStatus } from '../hooks/use-portal-pwa';
import { PortalTopbarActions } from './portal-topbar-actions';

interface PortalTopbarProps {
  isAuthenticated: boolean;
  canPair: boolean;
  isBound: boolean;
  isAcceptingOrders: boolean;
  ordersToggleLoading: boolean;
  signingOut: boolean;
  onBrandNavigate: (e: React.MouseEvent<HTMLAnchorElement>) => void;
  onPairClick: () => void;
  onSignOut: () => void;
  onToggleOrders: () => void;
  onOpenMenu: () => void;
}

export function PortalTopbar(p: PortalTopbarProps) {
  const online = useOnlineStatus();
  return (
    <header className="portal-topbar">
      <div className="portal-container portal-topbar-inner">
        <Link href="/" className="portal-brand-link" onClick={p.onBrandNavigate}>
          <img
            src="/favicon.png"
            alt="SnapPrint"
            style={{ width: '28px', height: '28px', borderRadius: '6px', display: 'block' }}
          />
          <span style={{ fontSize: '1.125rem', fontWeight: 700 }}>SnapPrint</span>
          <span className="portal-badge">Shop Portal</span>
        </Link>
        {p.isAuthenticated && (
          <>
            <div
              className="portal-desktop-only"
              style={{ alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}
            >
              <PortalTopbarActions
                canPair={p.canPair}
                isBound={p.isBound}
                onPairClick={p.onPairClick}
                onSignOut={p.onSignOut}
                signingOut={p.signingOut}
                isAcceptingOrders={p.isAcceptingOrders}
                ordersToggleLoading={p.ordersToggleLoading}
                onToggleOrders={p.onToggleOrders}
                isOffline={!online}
              />
            </div>
            <button
              type="button"
              className="portal-mobile-only portal-hamburger-btn"
              aria-label="Open shop menu"
              onClick={p.onOpenMenu}
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                aria-hidden="true"
              >
                <path strokeLinecap="round" d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
          </>
        )}
      </div>
    </header>
  );
}
