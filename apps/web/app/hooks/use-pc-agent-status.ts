'use client';

import { useEffect, useState } from 'react';
import { subscribeStudioFleetStatus } from '../../src/studio-fleet-store';

export function usePcAgentStatus(activeStudioId?: string): boolean {
  const [isPcBound, setIsPcBound] = useState(false);

  useEffect(() => {
    if (!activeStudioId) {
      setIsPcBound(false);
      return;
    }

    return subscribeStudioFleetStatus(activeStudioId, (state) => {
      setIsPcBound(state.isPcBound);
    });
  }, [activeStudioId]);

  return isPcBound;
}
