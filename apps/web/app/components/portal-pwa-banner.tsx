'use client';

import type React from 'react';
import { usePortalPwa } from '../hooks/use-portal-pwa';
import type { NavGuardFn } from '../hooks/use-unsaved-changes-guard';

interface PortalPwaBannerProps {
  navGuardRef?: React.MutableRefObject<NavGuardFn | null>;
}

const barBase: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '12px',
  flexWrap: 'wrap',
  padding: '10px 14px',
  borderRadius: '10px',
  fontSize: '13px',
  fontWeight: 600,
  marginBottom: '12px',
};

export function PortalPwaBanner({ navGuardRef }: PortalPwaBannerProps) {
  const { isOffline, reconnected, dismissReconnected, updateReady, applyUpdate } =
    usePortalPwa(navGuardRef);

  if (!isOffline && !reconnected && !updateReady) return null;

  return (
    <div>
      {isOffline && (
        <div
          role="status"
          style={{
            ...barBase,
            backgroundColor: '#fffbeb',
            border: '1px solid #fde68a',
            color: '#92400e',
          }}
        >
          <span>
            You are offline. Order acceptance, counter payments, and print dispatch are disabled
            until connection returns.
          </span>
        </div>
      )}
      {reconnected && !isOffline && (
        <div
          role="status"
          style={{
            ...barBase,
            backgroundColor: '#f0fdf4',
            border: '1px solid #bbf7d0',
            color: '#166534',
          }}
        >
          <span style={{ flex: '1 1 180px', minWidth: 0 }}>
            Connection restored — syncing latest shop state.
          </span>
          <button
            type="button"
            onClick={dismissReconnected}
            aria-label="Dismiss reconnect notice"
            style={{
              background: 'none',
              border: 'none',
              color: '#166534',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
              minHeight: '44px',
              minWidth: '44px',
              padding: '0 8px',
              flexShrink: 0,
            }}
          >
            Dismiss
          </button>
        </div>
      )}
      {updateReady && !isOffline && (
        <div
          role="status"
          style={{
            ...barBase,
            backgroundColor: '#eff6ff',
            border: '1px solid #bfdbfe',
            color: '#1e40af',
          }}
        >
          <span style={{ flex: '1 1 180px', minWidth: 0 }}>
            A newer version of SnapPrint Portal is ready.
          </span>
          <button
            type="button"
            onClick={applyUpdate}
            style={{
              padding: '6px 14px',
              minHeight: '44px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: '#0284c7',
              color: '#ffffff',
              fontSize: '12px',
              flexShrink: 0,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Reload to Update
          </button>
        </div>
      )}
    </div>
  );
}
