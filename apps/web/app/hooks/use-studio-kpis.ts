import { operatorRequestKey, STUDIO_RECONCILE_MS } from '../../src/operator-requests';
import { fetchStudioMetrics } from '../../src/workspace-client';
import { useServerRequest } from './use-server-request';

export function useStudioKpis(studioId: string) {
  const query = useServerRequest(
    operatorRequestKey(studioId, 'metrics'),
    (signal) => fetchStudioMetrics(studioId, undefined, signal),
    { staleMs: STUDIO_RECONCILE_MS, pollMs: STUDIO_RECONCILE_MS }
  );
  return { metrics: query.data ?? null, loading: query.loading };
}
