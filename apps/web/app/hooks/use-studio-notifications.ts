'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { StudioRealtimeEvent } from '@snapprint/contracts';
import { resolveHardwareAlertLabel } from '@snapprint/domain';
import {
  buildAlertFromRealtimeEvent,
  claimCrossTabNotification,
  type PortalNotificationItem,
  showForegroundBrowserNotification,
} from '../../src/portal-notifications';
import { ShopPrinterStatus } from '../../src/printer-client';
import { playAlertWarningBeep } from '../../src/sound-alerts';
import { subscribeStudioFleetStatus } from '../../src/studio-fleet-store';

export type { PortalNotificationItem };

const MAX_ALERTS = 4;
const AUTO_DISMISS_MS = 8_000;

export function useStudioNotifications(studioId?: string) {
  const [alerts, setAlerts] = useState<PortalNotificationItem[]>([]);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const prevFleetStatusRef = useRef<ShopPrinterStatus | null>(null);
  const seenPrinterErrorsRef = useRef<Set<string>>(new Set());

  const pushAlert = useCallback((item: PortalNotificationItem) => {
    if (seenIdsRef.current.has(item.id)) return;
    seenIdsRef.current.add(item.id);
    if (seenIdsRef.current.size > 200) seenIdsRef.current.clear();
    setAlerts((prev) => [item, ...prev.filter((a) => a.id !== item.id)].slice(0, MAX_ALERTS));
    showForegroundBrowserNotification(item);
  }, []);

  const dismissAlert = useCallback((id: string) => {
    setAlerts((prev) => prev.filter((a) => a.id !== id));
  }, []);

  useEffect(() => {
    setAlerts([]);
    seenIdsRef.current.clear();
    prevFleetStatusRef.current = null;
    seenPrinterErrorsRef.current.clear();
    if (!studioId) return;

    return subscribeStudioFleetStatus(studioId, (state) => {
      const prev = prevFleetStatusRef.current;
      prevFleetStatusRef.current = state.status;
      if (prev === 'connected' && state.status === 'offline') {
        const tag = `fleet_offline_${studioId}`;
        if (claimCrossTabNotification(`sound:${tag}`)) playAlertWarningBeep();
        pushAlert({
          id: `${tag}_${Date.now()}`,
          tag,
          title: 'Printer / PC Agent Offline',
          message: 'Shop printer agent is offline. Check Windows Print Service on shop PC.',
          severity: 'danger',
          targetView: 'printer_setup',
          actionLabel: 'Check Printers',
          sticky: true,
        });
      } else if (prev === 'offline' && state.status === 'connected') {
        setAlerts((curr) => curr.filter((a) => !a.id.startsWith(`fleet_offline_${studioId}_`)));
        const tag = `fleet_online_${studioId}`;
        pushAlert({
          id: `${tag}_${Date.now()}`,
          tag,
          title: 'Printer Connected',
          message: 'Shop printer agent is back online.',
          severity: 'success',
          targetView: 'printer_setup',
          actionLabel: 'View Printers',
        });
      }
      for (const p of state.printers) {
        if (p.isEnabled === false) continue;
        const hw = p.telemetry?.hardwareAlert;
        const errKey = `${p.id}:${p.status}:${hw ?? 'none'}`;
        if (
          (p.status === 'error' || (hw && hw !== 'none')) &&
          !seenPrinterErrorsRef.current.has(errKey)
        ) {
          seenPrinterErrorsRef.current.add(errKey);
          const detail = hw && hw !== 'none' ? resolveHardwareAlertLabel(hw) : 'Printer error';
          if (claimCrossTabNotification(`sound:printer_err_${errKey}`)) playAlertWarningBeep();
          pushAlert({
            id: `printer_err_${errKey}`,
            title: `Printer Alert · ${p.name}`,
            message: detail,
            severity: 'danger',
            targetView: 'printer_setup',
            actionLabel: 'View Printers',
            sticky: true,
          });
        }
      }
    });
  }, [studioId, pushAlert]);

  useEffect(() => {
    const timers = alerts
      .filter((a) => !a.sticky)
      .map((a) => setTimeout(() => dismissAlert(a.id), AUTO_DISMISS_MS));
    return () => timers.forEach(clearTimeout);
  }, [alerts, dismissAlert]);

  const handleNotificationEvent = useCallback(
    (evt: StudioRealtimeEvent) => {
      const alert = buildAlertFromRealtimeEvent(evt);
      if (alert) pushAlert(alert);
    },
    [pushAlert]
  );

  return { alerts, dismissAlert, handleNotificationEvent };
}
