'use client';

import React from 'react';
import { DEFAULT_SERVICE_BINARY_NAME, getServiceDownloadUrl } from '../../src/printer-client';
import { DownloadIcon } from './portal-icons';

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
  isOffline?: boolean;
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
  isOffline = false,
}: PortalTopbarActionsProps) {
  return (
    <>
      <a
        href={getServiceDownloadUrl()}
        download={DEFAULT_SERVICE_BINARY_NAME}
        target="_blank"
        rel="noopener noreferrer"
        className="portal-download-btn"
      >
        <DownloadIcon size={14} />
        <span>Download</span>
      </a>
      {canPair && onToggleOrders && (
        <button
          type="button"
          onClick={onToggleOrders}
          disabled={ordersToggleLoading || isOffline}
          title={isOffline ? 'Reconnect to change order acceptance' : undefined}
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
