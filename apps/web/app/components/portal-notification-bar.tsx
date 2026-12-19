'use client';

import React, { useContext, useEffect, useState } from 'react';
import { StudioLiveContext } from '../hooks/use-studio-live-sync';
import { OperatorView } from './operator-portal-styles';

interface PortalNotificationBarProps {
  onNavigate?: (view: OperatorView) => void;
}

const SEVERITY = {
  info: { bg: '#eff6ff', border: '#bfdbfe', fg: '#1e40af' },
  success: { bg: '#f0fdf4', border: '#bbf7d0', fg: '#166534' },
  danger: { bg: '#fef2f2', border: '#fecaca', fg: '#991b1b' },
} as const;

export function PortalNotificationBar({ onNavigate }: PortalNotificationBarProps) {
  const { alerts, dismissAlert } = useContext(StudioLiveContext);
  const [permState, setPermState] = useState<'unsupported' | NotificationPermission>('unsupported');

  useEffect(() => {
    if (typeof window !== 'undefined' && typeof Notification !== 'undefined') {
      setPermState(Notification.permission);
    }
  }, []);

  if (alerts.length === 0) return null;

  const requestPerm = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      setPermState(await Notification.requestPermission());
    } catch {
      /* Ignore unsupported browser contexts */
    }
  };

  return (
    <section
      role="region"
      aria-label="Operational Alerts"
      aria-live="polite"
      style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' }}
    >
      {permState === 'default' && (
        <div className="portal-notif-optin">
          <span>Enable browser notifications for incoming orders while switching tabs?</span>
          <button
            type="button"
            onClick={() => void requestPerm()}
            className="portal-notif-optin-btn"
          >
            Enable Alerts
          </button>
        </div>
      )}
      {alerts.map((alert) => {
        const theme = SEVERITY[alert.severity];
        return (
          <div
            key={alert.id}
            role={alert.severity === 'danger' ? 'alert' : 'status'}
            className="portal-notif-card"
            style={{ backgroundColor: theme.bg, borderColor: theme.border, color: theme.fg }}
          >
            <div style={{ minWidth: 0, flex: '1 1 200px' }}>
              <div style={{ fontSize: '0.875rem', fontWeight: 700 }}>{alert.title}</div>
              <div style={{ fontSize: '0.8125rem', opacity: 0.92 }}>{alert.message}</div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => (onNavigate(alert.targetView), dismissAlert(alert.id))}
                  className="portal-notif-action-btn"
                  style={{ borderColor: theme.border, color: theme.fg }}
                >
                  {alert.actionLabel}
                </button>
              )}
              <button
                type="button"
                aria-label={`Dismiss ${alert.title}`}
                onClick={() => dismissAlert(alert.id)}
                className="portal-notif-dismiss-btn"
                style={{ color: theme.fg }}
              >
                ✕
              </button>
            </div>
          </div>
        );
      })}
    </section>
  );
}
