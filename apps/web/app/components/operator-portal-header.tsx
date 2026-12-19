'use client';

import React from 'react';
import { OperatorView } from './operator-portal-styles';
import { PortalTopbarActions } from './portal-topbar-actions';
import { PrinterStatusBadge } from './printer-status-badge';

export type { OperatorView };

interface OperatorPortalHeaderProps {
  userName?: string;
  userEmail?: string;
  isPlatformAdmin: boolean;
  logoutLoading: boolean;
  onLogout: () => void;
  hideSignOut?: boolean;
  onClosePortal?: () => void;
  studioName?: string;
  studioId?: string;
  isBound?: boolean;
  onOpenPairing?: () => void;
  onNavigateAdmin?: () => void;
}

export function OperatorPortalHeader({
  isPlatformAdmin,
  logoutLoading,
  onLogout,
  hideSignOut = false,
  onClosePortal,
  studioName,
  studioId,
  isBound = false,
  onOpenPairing,
  onNavigateAdmin,
}: OperatorPortalHeaderProps) {
  const headingTitle = studioName || 'SnapPrint Operator Portal';
  const showActions = isPlatformAdmin || !hideSignOut || Boolean(onClosePortal);

  return (
    <header className="portal-studio-header">
      <div style={{ minWidth: 0, flex: '1 1 200px' }}>
        <div className="portal-studio-title-row">
          <h1 className="portal-studio-title">{headingTitle}</h1>
          {studioId && <PrinterStatusBadge studioId={studioId} />}
        </div>
      </div>

      {showActions && (
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexShrink: 0 }}>
          {isPlatformAdmin && (
            <a
              href="/admin"
              onClick={(e) => {
                if (!onNavigateAdmin) return;
                e.preventDefault();
                onNavigateAdmin();
              }}
              style={{
                padding: '0.4rem 0.75rem',
                backgroundColor: '#0284c7',
                color: '#ffffff',
                borderRadius: '0.375rem',
                fontSize: '0.8125rem',
                fontWeight: 600,
                textDecoration: 'none',
                minHeight: '44px',
                display: 'inline-flex',
                alignItems: 'center',
              }}
            >
              Admin Workspace →
            </a>
          )}
          <PortalTopbarActions
            canPair={!hideSignOut && Boolean(studioId)}
            isBound={isBound}
            onPairClick={onOpenPairing}
            onSignOut={onLogout}
            signingOut={logoutLoading}
            hideSignOut={hideSignOut}
          />
          {onClosePortal && (
            <button
              type="button"
              onClick={onClosePortal}
              aria-label="Close Portal"
              className="dialog-close-btn"
              style={{ fontSize: '1.1rem' }}
            >
              ✕
            </button>
          )}
        </div>
      )}
    </header>
  );
}
