import { createContext, useCallback } from 'react';
import { StudioRealtimeEvent } from '@snapprint/contracts';
import { isAuthenticatedRequestEnabled } from '../../src/request-store';
import { invalidateStudioEvent } from '../../src/operator-requests';
import { useOrderSoundAlerts } from './use-order-sound-alerts';
import { useStudioEvents } from './use-studio-events';

export const StudioLiveContext = createContext({
  isLiveConnected: false,
  muted: false,
  toggleMute: () => {},
});

export function useStudioLiveSync(studioId?: string, soundEnabled = false) {
  if (!isAuthenticatedRequestEnabled()) studioId = undefined;
  const { muted, toggleMute, handleRealtimeEvent } = useOrderSoundAlerts();
  const onStudioEvent = useCallback(
    (event: StudioRealtimeEvent) => {
      if (!studioId || event.studioId !== studioId) return;
      if (soundEnabled) handleRealtimeEvent(event);
      invalidateStudioEvent(studioId, event.type, event.orderId);
    },
    [handleRealtimeEvent, soundEnabled, studioId]
  );
  const { isLiveConnected } = useStudioEvents(studioId, onStudioEvent);
  return { isLiveConnected, muted, toggleMute };
}
