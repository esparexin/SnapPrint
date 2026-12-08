import { useEffect, useState } from 'react';
import { StudioMetricsResponse } from '@snapprint/contracts';
import { clearStudioMetricsCache, fetchStudioMetrics } from '../../src/workspace-client';

const KPI_POLL_INTERVAL_MS = 30_000;

export function useStudioKpis(studioId: string) {
  const [metrics, setMetrics] = useState<StudioMetricsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    let inFlight = false;
    let lastFetchedAt = 0;

    async function load() {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (inFlight) return;
      inFlight = true;
      try {
        const data = await fetchStudioMetrics(studioId);
        if (mounted) {
          setMetrics(data);
          lastFetchedAt = Date.now();
        }
      } catch {
        // Fallback silently if offline or unauthorized
      } finally {
        inFlight = false;
        if (mounted) setLoading(false);
      }
    }

    load();
    const interval = setInterval(load, KPI_POLL_INTERVAL_MS);

    const onVisibility = () => {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - lastFetchedAt >= KPI_POLL_INTERVAL_MS
      ) {
        load();
      }
    };
    const onRefresh = (e: Event) => {
      const id = (e as CustomEvent<{ studioId?: string }>).detail?.studioId;
      if (!id || id === studioId) {
        clearStudioMetricsCache(studioId);
        load();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('snapprint:studio-refresh', onRefresh);

    return () => {
      mounted = false;
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('snapprint:studio-refresh', onRefresh);
    };
  }, [studioId]);

  return { metrics, loading };
}
