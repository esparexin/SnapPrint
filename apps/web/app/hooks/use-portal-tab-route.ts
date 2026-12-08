'use client';

import { MutableRefObject, useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { OPERATOR_VIEWS, OperatorView } from '../components/operator-portal-styles';

export const DEFAULT_OPERATOR_VIEW: OperatorView = 'orders';
export type PortalNavGuardRef = MutableRefObject<((run: () => void) => void) | null>;

export interface PortalRouteContext {
  committedView: OperatorView;
  committedHref: string;
  guardRef: PortalNavGuardRef;
}

const VALID_VIEWS = new Set<string>(OPERATOR_VIEWS);
const listeners = new Set<() => void>();
let activeContext: PortalRouteContext | null = null;

export function parseOperatorTab(search: string): OperatorView {
  const tab = new URLSearchParams(search).get('tab');
  return tab && VALID_VIEWS.has(tab) ? (tab as OperatorView) : DEFAULT_OPERATOR_VIEW;
}

export function buildPortalTabUrl(
  pathname: string,
  search: string,
  hash: string,
  nextView: OperatorView
): string {
  const params = new URLSearchParams(search);
  params.set('tab', nextView);
  const query = params.toString();
  return `${pathname}${query ? `?${query}` : ''}${hash}`;
}

const getCurrentHref = () =>
  `${window.location.pathname}${window.location.search}${window.location.hash}`;
const notifySubscribers = () => listeners.forEach((listener) => listener());

export function processPortalPopState(ctx: PortalRouteContext | null = activeContext): void {
  if (typeof window === 'undefined') return;
  const targetView = parseOperatorTab(window.location.search);
  const targetHref = getCurrentHref();

  if (
    ctx &&
    ctx.committedView === 'printer_setup' &&
    targetView !== 'printer_setup' &&
    ctx.guardRef.current
  ) {
    let ranSync = false;
    ctx.guardRef.current(() => {
      ranSync = true;
      if (getCurrentHref() !== targetHref) window.history.pushState(null, '', targetHref);
      ctx.committedView = targetView;
      ctx.committedHref = targetHref;
      notifySubscribers();
    });
    if (!ranSync) window.history.pushState(null, '', ctx.committedHref);
    return;
  }

  if (ctx) {
    ctx.committedView = targetView;
    ctx.committedHref = targetHref;
  }
  notifySubscribers();
}

export function navigatePortalTab(nextView: OperatorView, ctx: PortalRouteContext | null): void {
  if (typeof window === 'undefined' || parseOperatorTab(window.location.search) === nextView) {
    return;
  }
  const nextHref = buildPortalTabUrl(
    window.location.pathname,
    window.location.search,
    window.location.hash,
    nextView
  );
  window.history.pushState(null, '', nextHref);
  if (ctx) {
    ctx.committedView = nextView;
    ctx.committedHref = nextHref;
  }
  notifySubscribers();
}

const handleWindowPopState = () => processPortalPopState(activeContext);

export function subscribePortalTabRoute(listener: () => void): () => void {
  if (typeof window !== 'undefined' && listeners.size === 0) {
    window.addEventListener('popstate', handleWindowPopState);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (typeof window !== 'undefined' && listeners.size === 0) {
      window.removeEventListener('popstate', handleWindowPopState);
    }
  };
}

export const getPortalTabSnapshot = (): OperatorView =>
  typeof window === 'undefined' ? DEFAULT_OPERATOR_VIEW : parseOperatorTab(window.location.search);

export const getPortalTabServerSnapshot = (): OperatorView => DEFAULT_OPERATOR_VIEW;

export function usePortalTabRoute(guardRef: PortalNavGuardRef) {
  const activeView = useSyncExternalStore(
    subscribePortalTabRoute,
    getPortalTabSnapshot,
    getPortalTabServerSnapshot
  );
  const contextRef = useRef<PortalRouteContext>({
    committedView: activeView,
    committedHref: typeof window !== 'undefined' ? getCurrentHref() : '/portal',
    guardRef,
  });

  useEffect(() => {
    contextRef.current.guardRef = guardRef;
    contextRef.current.committedView = activeView;
    if (typeof window !== 'undefined') contextRef.current.committedHref = getCurrentHref();
    activeContext = contextRef.current;
    return () => {
      if (activeContext === contextRef.current) activeContext = null;
    };
  }, [activeView, guardRef]);

  const pushView = useCallback(
    (nextView: OperatorView) => navigatePortalTab(nextView, contextRef.current),
    []
  );

  return { activeView, pushView };
}
