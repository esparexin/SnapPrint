'use client';

import { MutableRefObject, useCallback, useEffect, useRef, useSyncExternalStore } from 'react';

export type TabNavGuardRef = MutableRefObject<((run: () => void) => void) | null>;

export interface TabRouteContext<T extends string> {
  committedView: T;
  committedHref: string;
  guardRef: TabNavGuardRef;
}

export function buildQueryTabUrl(
  pathname: string,
  search: string,
  hash: string,
  nextTab: string
): string {
  const params = new URLSearchParams(search);
  params.set('tab', nextTab);
  const query = params.toString();
  return `${pathname}${query ? `?${query}` : ''}${hash}`;
}

const getCurrentHref = () =>
  `${window.location.pathname}${window.location.search}${window.location.hash}`;

export function createTabRouteStore<T extends string>(
  parseTab: (search: string) => T,
  defaultTab: T,
  basePath: string
) {
  const listeners = new Set<() => void>();
  let activeContext: TabRouteContext<T> | null = null;
  const notifySubscribers = () => listeners.forEach((listener) => listener());

  const processPopState = (ctx: TabRouteContext<T> | null = activeContext): void => {
    if (typeof window === 'undefined') return;
    const targetView = parseTab(window.location.search);
    const targetHref = getCurrentHref();

    if (ctx && targetView !== ctx.committedView && ctx.guardRef.current) {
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
  };

  const navigateTab = (nextView: T, ctx: TabRouteContext<T> | null): void => {
    if (typeof window === 'undefined' || parseTab(window.location.search) === nextView) {
      return;
    }
    const nextHref = buildQueryTabUrl(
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
  };

  const handleWindowPopState = () => processPopState(activeContext);

  const subscribe = (listener: () => void): (() => void) => {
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
  };

  const getSnapshot = (): T =>
    typeof window === 'undefined' ? defaultTab : parseTab(window.location.search);

  const getServerSnapshot = (): T => defaultTab;

  const useTabRoute = (guardRef: TabNavGuardRef) => {
    const activeView = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
    const contextRef = useRef<TabRouteContext<T>>({
      committedView: activeView,
      committedHref: typeof window !== 'undefined' ? getCurrentHref() : basePath,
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

    const pushView = useCallback((nextView: T) => navigateTab(nextView, contextRef.current), []);

    return { activeView, pushView };
  };

  return {
    processPopState,
    navigateTab,
    subscribe,
    getSnapshot,
    getServerSnapshot,
    useTabRoute,
  };
}
