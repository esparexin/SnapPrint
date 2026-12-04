import { useCallback, useState } from 'react';
import { StudioRealtimeEvent } from '@snapprint/contracts';
import { clearFleetStatusCache } from '../../src/printer-client';
import { useOrderSoundAlerts } from './use-order-sound-alerts';
import { useStudioEvents } from './use-studio-events';

export function useStudioLiveSync(studioId: string, onOrdersChange: () => void | Promise<void>) {
  const [queueRefreshKey, setQueueRefreshKey] = useState(0);
  const { muted, toggleMute, handleRealtimeEvent } = useOrderSoundAlerts();

  const onStudioEvent = useCallback(
    (evt: StudioRealtimeEvent) => {
      handleRealtimeEvent(evt);
      if (evt.type === 'printer.status_changed') {
        clearFleetStatusCache();
        return;
      }
      void onOrdersChange();
      setQueueRefreshKey((k) => k + 1);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('snapprint:studio-refresh', { detail: { studioId } }));
      }
    },
    [handleRealtimeEvent, onOrdersChange, studioId]
  );

  const { isLiveConnected } = useStudioEvents(studioId, onStudioEvent);

  return {
    isLiveConnected,
    muted,
    toggleMute,
    queueRefreshKey,
    bumpQueueRefresh: () => setQueueRefreshKey((k) => k + 1),
  };
}
