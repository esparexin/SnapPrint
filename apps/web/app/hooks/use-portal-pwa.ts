'use client';

import type React from 'react';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  getOnlineSnapshot,
  getServerOnlineSnapshot,
  isPortalPwaPath,
  PORTAL_SW_PATH,
  PORTAL_SW_SCOPE,
  subscribeOnlineStatus,
} from '../../src/portal-pwa';
import { browserRequests, isAuthenticatedRequestEnabled } from '../../src/request-store';
import type { NavGuardFn } from './use-unsaved-changes-guard';

export function useOnlineStatus(): boolean {
  return useSyncExternalStore(subscribeOnlineStatus, getOnlineSnapshot, getServerOnlineSnapshot);
}

export function usePortalPwa(navGuardRef?: React.MutableRefObject<NavGuardFn | null>) {
  const online = useOnlineStatus();
  const isOffline = !online;
  const wasOfflineRef = useRef(false);
  const [reconnected, setReconnected] = useState(false);
  const [updateReady, setUpdateReady] = useState(false);
  const waitingWorkerRef = useRef<ServiceWorker | null>(null);
  const reloadingRef = useRef(false);

  useEffect(() => {
    if (!online) {
      wasOfflineRef.current = true;
      setReconnected(false);
      return;
    }
    if (!wasOfflineRef.current) return;
    wasOfflineRef.current = false;
    setReconnected(true);
    if (isAuthenticatedRequestEnabled()) {
      browserRequests.invalidate(['authenticated']);
    }
    const timer = window.setTimeout(() => setReconnected(false), 6000);
    return () => window.clearTimeout(timer);
  }, [online]);

  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    if (!isPortalPwaPath(window.location.pathname)) return;

    let disposed = false;
    let activeReg: ServiceWorkerRegistration | null = null;
    let activeInstalling: ServiceWorker | null = null;

    const markWaiting = (worker: ServiceWorker | null) => {
      if (disposed || !worker) return;
      waitingWorkerRef.current = worker;
      setUpdateReady(true);
    };

    const handleInstallingState = () => {
      if (!activeInstalling || activeInstalling.state !== 'installed') return;
      if (navigator.serviceWorker.controller) markWaiting(activeInstalling);
    };

    const handleUpdateFound = () => {
      const installing = activeReg?.installing;
      if (!installing) return;
      activeInstalling?.removeEventListener('statechange', handleInstallingState);
      activeInstalling = installing;
      activeInstalling.addEventListener('statechange', handleInstallingState);
    };

    const handleControllerChange = () => {
      if (reloadingRef.current) window.location.reload();
    };

    navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);
    void navigator.serviceWorker
      .register(PORTAL_SW_PATH, { scope: PORTAL_SW_SCOPE })
      .then((reg) => {
        if (disposed) return;
        activeReg = reg;
        if (reg.waiting && navigator.serviceWorker.controller) markWaiting(reg.waiting);
        reg.addEventListener('updatefound', handleUpdateFound);
      })
      .catch(() => {
        // Ignore SW registration failure in unsupported/restricted browser contexts.
      });

    return () => {
      disposed = true;
      activeInstalling?.removeEventListener('statechange', handleInstallingState);
      activeReg?.removeEventListener('updatefound', handleUpdateFound);
      navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
    };
  }, []);

  const applyUpdate = useCallback(() => {
    const worker = waitingWorkerRef.current;
    if (!worker) return;
    const trigger = () => {
      reloadingRef.current = true;
      worker.postMessage({ type: 'SKIP_WAITING' });
    };
    if (navGuardRef?.current) navGuardRef.current(trigger);
    else trigger();
  }, [navGuardRef]);

  return {
    isOffline,
    reconnected,
    dismissReconnected: useCallback(() => setReconnected(false), []),
    updateReady,
    applyUpdate,
  };
}
