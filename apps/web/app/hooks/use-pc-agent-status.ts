'use client';

import { studioFleetRequest } from '../../src/studio-fleet-store';
import { useServerRequest } from './use-server-request';

export function usePcAgentStatus(activeStudioId?: string): boolean {
  const fleet = studioFleetRequest(activeStudioId ?? '');
  return (
    useServerRequest(activeStudioId ? fleet.key : null, fleet.load, fleet.policy).data?.isPcBound ??
    false
  );
}
