'use client';

import { useState } from 'react';
import { Studio } from '@snapprint/contracts';
import { operatorRequestKey, STUDIO_RECONCILE_MS } from '../../src/operator-requests';
import { browserRequests } from '../../src/request-store';
import { fetchStudio, updateStudioProfile } from '../../src/workspace-client';
import { useServerRequest } from './use-server-request';

export function useStudioOrderAcceptance(studioId?: string) {
  const studioKey = studioId ? operatorRequestKey(studioId, 'studio') : null;
  const studioQuery = useServerRequest(
    studioKey,
    (signal) => fetchStudio(studioId!, undefined, signal),
    { staleMs: STUDIO_RECONCILE_MS }
  );
  const isAcceptingOrders = studioQuery.data?.studio.settings?.isAcceptingOrders ?? true;
  const [toggling, setToggling] = useState(false);
  const [toggleError, setToggleError] = useState<string | null>(null);

  const toggleAcceptingOrders = async () => {
    if (!studioId || !studioKey || toggling) return;
    setToggling(true);
    setToggleError(null);
    try {
      const res = await updateStudioProfile(studioId, {
        isAcceptingOrders: !isAcceptingOrders,
      });
      browserRequests.update<{ studio: Studio; role: string; permissions: string[] }>(
        studioKey,
        (prev) => ({ ...prev, studio: res.studio })
      );
    } catch (err) {
      setToggleError(err instanceof Error ? err.message : 'Failed to update order acceptance.');
    } finally {
      setToggling(false);
    }
  };

  return { isAcceptingOrders, toggling, toggleError, toggleAcceptingOrders };
}
