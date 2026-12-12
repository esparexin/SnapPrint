'use client';

import { useCallback, useMemo, useSyncExternalStore } from 'react';
import {
  browserRequests,
  RequestKey,
  RequestPolicy,
  RequestSnapshot,
} from '../../src/request-store';

const SERVER_SNAPSHOT = { fetching: false };

export function useServerRequest<T>(
  key: RequestKey | null,
  load: (signal: AbortSignal) => Promise<T>,
  policy: RequestPolicy<T> = {}
) {
  const serialized = key && JSON.stringify(key);
  const stableKey = useMemo(
    () => (serialized === null ? null : (JSON.parse(serialized) as RequestKey)),
    [serialized]
  );
  const binding = useMemo(() => ({ load }), [stableKey]);
  binding.load = load;
  const { staleMs, retainMs, pollMs } = policy;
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

  return {
    ...snapshot,
    loading: Boolean(stableKey && snapshot.data === undefined && snapshot.error === undefined),
    refresh,
  };
}
