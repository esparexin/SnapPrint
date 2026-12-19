'use client';

import React from 'react';
import { DEFAULT_SERVICE_BINARY_NAME, getServiceDownloadUrl } from '../../src/printer-client';
import { useOnlineStatus } from '../hooks/use-portal-pwa';

interface PortalTopbarActionsProps {
  canPair?: boolean;
  isBound?: boolean;
  onPairClick?: () => void;
  onSignOut: () => void;
  signingOut: boolean;
  hideSignOut?: boolean;
  isAcceptingOrders?: boolean;
  ordersToggleLoading?: boolean;
  onToggleOrders?: () => void;
}

export function PortalTopbarActions({
  canPair = false,
  isBound = false,
  onPairClick,
  onSignOut,
  signingOut,
  hideSignOut = false,
  isAcceptingOrders = true,
  ordersToggleLoading = false,
  onToggleOrders,
}: PortalTopbarActionsProps) {
  const online = useOnlineStatus();
  return (
    <>
      <a
        href={getServiceDownloadUrl()}
        download={DEFAULT_SERVICE_BINARY_NAME}
        target="_blank"
        rel="noopener noreferrer"
        className="portal-download-btn"
      >
        <span aria-hidden="true">📥</span>
        <span>Download</span>
      </a>
      {canPair && onToggleOrders && (
        <button
          type="button"
          onClick={onToggleOrders}
          disabled={ordersToggleLoading || !online}
          title={!online ? 'Reconnect to change order acceptance' : undefined}
          className={isAcceptingOrders ? 'portal-pause-btn' : 'portal-resume-btn'}
        >
          {ordersToggleLoading
            ? isAcceptingOrders
              ? 'Pausing...'
              : 'Resuming...'
            : isAcceptingOrders
              ? 'Pause Orders'
              : 'Resume Orders'}
        </button>
      )}
      {canPair && onPairClick && (
        <button type="button" onClick={onPairClick} className="portal-pair-btn">
          {isBound ? 'PC Agent Status' : '+ Pair PC Agent'}
        </button>
      )}
      {!hideSignOut && (
        <button
          type="button"
          onClick={onSignOut}
          disabled={signingOut}
          className="portal-signout-btn"
        >
          {signingOut ? 'Signing out...' : 'Sign Out'}
        </button>
      )}
    </>
  );
}
