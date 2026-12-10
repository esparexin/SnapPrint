'use client';

import { useEffect, useMemo, useState } from 'react';

const MINUTE_MS = 60_000;

export function computeServerClockOffsetMs(
  serverTimeIso?: string,
  clientNowMs: number = Date.now()
): number {
  if (!serverTimeIso) return 0;
  const parsed = Date.parse(serverTimeIso);
  return Number.isNaN(parsed) ? 0 : parsed - clientNowMs;
}

/**
 * Shared minute-based retention clock synchronized with serverTime.
 * Uses a single interval per list container rather than per-row timers.
 */
export function useSharedRetentionClock(serverTimeIso?: string): number {
  const [localNowMs, setLocalNowMs] = useState<number>(() => Date.now());
  const offsetMs = useMemo(
    () => computeServerClockOffsetMs(serverTimeIso, localNowMs),
    [serverTimeIso]
  );

  useEffect(() => {
    setLocalNowMs(Date.now());
  }, [serverTimeIso]);

  useEffect(() => {
    const tick = () => setLocalNowMs(Date.now());
    const interval = setInterval(tick, MINUTE_MS);
    const onVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        tick();
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
    }
    return () => {
      clearInterval(interval);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
      }
    };
  }, []);

  return localNowMs + offsetMs;
}
