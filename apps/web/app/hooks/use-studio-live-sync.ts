import { createContext, useCallback } from 'react';
import { StudioRealtimeEvent } from '@snapprint/contracts';
import { isAuthenticatedRequestEnabled } from '../../src/request-store';
import { invalidateStudioEvent } from '../../src/operator-requests';
import { useOrderSoundAlerts } from './use-order-sound-alerts';
import { useStudioEvents } from './use-studio-events';
import { type PortalNotificationItem, useStudioNotifications } from './use-studio-notifications';

export const StudioLiveContext = createContext<{
  isLiveConnected: boolean;
  muted: boolean;
  toggleMute: () => void;
  alerts: PortalNotificationItem[];
  dismissAlert: (id: string) => void;
}>({
  isLiveConnected: false,
  muted: false,
  toggleMute: () => {},
  alerts: [],
  dismissAlert: () => {},
});

export function useStudioLiveSync(studioId?: string, notificationsEnabled = false) {
  if (!isAuthenticatedRequestEnabled()) studioId = undefined;
  const { muted, toggleMute, handleRealtimeEvent } = useOrderSoundAlerts(studioId);
  const { alerts, dismissAlert, handleNotificationEvent } = useStudioNotifications(
    notificationsEnabled ? studioId : undefined
  );
  const onStudioEvent = useCallback(
    (event: StudioRealtimeEvent) => {
      if (!studioId || event.studioId !== studioId) return;
      if (notificationsEnabled) {
        handleRealtimeEvent(event);
        handleNotificationEvent(event);
      }
      invalidateStudioEvent(studioId, event.type, event.orderId);
    },
    [handleNotificationEvent, handleRealtimeEvent, notificationsEnabled, studioId]
  );
  const { isLiveConnected } = useStudioEvents(studioId, onStudioEvent);
  return { isLiveConnected, muted, toggleMute, alerts, dismissAlert };
}
