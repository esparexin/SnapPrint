import { operatorRequestKey, STUDIO_RECONCILE_MS } from './operator-requests';
import { fetchStudioFleetStatus, loadStudioFleetStatus } from './printer-client';
import { browserRequests } from './request-store';

export const STUDIO_FLEET_POLL_INTERVAL_MS = STUDIO_RECONCILE_MS;
export type StudioFleetStatusState = Awaited<ReturnType<typeof fetchStudioFleetStatus>>;

export function studioFleetRequest(studioId: string, fetchImpl: typeof fetch = fetch) {
  return {
    key: operatorRequestKey(studioId, 'fleet'),
    load: (signal: AbortSignal) => loadStudioFleetStatus(studioId, fetchImpl, signal),
    policy: { staleMs: STUDIO_RECONCILE_MS, pollMs: STUDIO_RECONCILE_MS },
  };
}

export function subscribeStudioFleetStatus(
  studioId: string,
  listener: (data: StudioFleetStatusState) => void,
  options?: { fetchImpl?: typeof fetch }
) {
  const { key, load, policy } = studioFleetRequest(studioId, options?.fetchImpl);
  let previous: StudioFleetStatusState | undefined;
  const notify = () => {
    const { data } = browserRequests.snapshot<StudioFleetStatusState>(key);
    if (data && data !== previous) listener(data);
    previous = data;
  };
  const unsubscribe = browserRequests.subscribe(key, load, policy, notify);
  notify();
  return unsubscribe;
}

export function resetStudioFleetStoreForTests() {
  browserRequests.clear(['authenticated']);
}
