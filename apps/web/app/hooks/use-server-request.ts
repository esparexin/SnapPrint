'use client';

import { useCallback, useMemo, useRef, useSyncExternalStore } from 'react';
import {
  browserRequests,
  RequestKey,
  RequestPolicy,
  RequestSnapshot,
} from '../../src/request-store';

const SERVER_SNAPSHOT = { fetching: false };

export interface UseServerRequestPolicy<T> extends RequestPolicy<T> {
  keepPrevious?: boolean;
  retainScope?: string;
}

export function useServerRequest<T>(
  key: RequestKey | null,
  load: (signal: AbortSignal) => Promise<T>,
  policy: UseServerRequestPolicy<T> = {}
) {
  const serialized = key && JSON.stringify(key);
  const stableKey = useMemo(
    () => (serialized === null ? null : (JSON.parse(serialized) as RequestKey)),
    [serialized]
  );
  const binding = useMemo(() => ({ load }), [stableKey]);
  binding.load = load;
  const { staleMs, retainMs, pollMs, keepPrevious = false, retainScope = 'default' } = policy;
  const lastResolvedRef = useRef<{ scope: string; data: T } | null>(null);
  const subscribe = useCallback(
    (listener: () => void) =>
      stableKey
        ? browserRequests.subscribe<T>(
            stableKey,
            (signal) => binding.load(signal),
            { staleMs, retainMs, pollMs },
            listener
          )
        : () => {},
    [stableKey, binding, staleMs, retainMs, pollMs]
  );
  const getSnapshot = useCallback<() => RequestSnapshot<T>>(
    () => (stableKey ? browserRequests.snapshot<T>(stableKey) : SERVER_SNAPSHOT),
    [stableKey]
  );
  const snapshot = useSyncExternalStore<RequestSnapshot<T>>(
    subscribe,
    getSnapshot,
    () => SERVER_SNAPSHOT
  );
  const refresh = useCallback(
    () =>
      stableKey
        ? browserRequests.read(stableKey, (signal) => binding.load(signal), { retainMs }, true)
        : Promise.resolve(undefined),
    [stableKey, binding, retainMs]
  );

  if (!stableKey || (lastResolvedRef.current && lastResolvedRef.current.scope !== retainScope)) {
    lastResolvedRef.current = null;
  }
  if (snapshot.data !== undefined) {
    lastResolvedRef.current = { scope: retainScope, data: snapshot.data };
  }

  const canUsePrevious = Boolean(
    keepPrevious &&
      stableKey &&
      snapshot.data === undefined &&
      snapshot.error === undefined &&
      lastResolvedRef.current?.scope === retainScope
  );
  const resolvedData =
    snapshot.data ?? (canUsePrevious ? lastResolvedRef.current?.data : undefined);

  return {
    ...snapshot,
    data: resolvedData,
    isPlaceholderData: canUsePrevious,
    loading: Boolean(stableKey && resolvedData === undefined && snapshot.error === undefined),
    refresh,
  };
}
