import { useEffect, useRef, useState } from 'react';
import {
  StudioRealtimeEvent,
  StudioRealtimeEventSchema,
  StudioRealtimeEventTypeSchema,
} from '@snapprint/contracts';
import { authenticatedRequestKey } from '../../src/request-store';
import { getStudioEventsUrl } from '../../src/print-queue-client';

export function useStudioEvents(
  studioId: string | undefined,
  onEvent: (event: StudioRealtimeEvent) => void
): { isLiveConnected: boolean } {
  const [connectedStudioId, setConnectedStudioId] = useState<string>();
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  const generation = authenticatedRequestKey('operator')[1];

  useEffect(() => {
    if (!studioId || typeof window === 'undefined' || typeof EventSource === 'undefined') {
      setConnectedStudioId(undefined);
      return;
    }

    const source = new EventSource(getStudioEventsUrl(studioId), { withCredentials: true });
    let receivedHandshake = false;
    const handleMessage = (raw: MessageEvent<string>) => {
      try {
        const parsed = StudioRealtimeEventSchema.safeParse(JSON.parse(raw.data));
        if (!parsed.success || parsed.data.studioId !== studioId) return;
        if (parsed.data.type === 'connected') {
          setConnectedStudioId(studioId);
          if (receivedHandshake) onEventRef.current(parsed.data);
          receivedHandshake = true;
          return;
        }
        onEventRef.current(parsed.data);
      } catch {
        // Ignore malformed SSE frames
      }
    };

    for (const evtType of StudioRealtimeEventTypeSchema.options) {
      source.addEventListener(evtType, handleMessage as EventListener);
    }
    source.onopen = () => setConnectedStudioId(studioId);
    source.onerror = () => setConnectedStudioId(undefined);

    return () => {
      setConnectedStudioId(undefined);
      for (const evtType of StudioRealtimeEventTypeSchema.options) {
        source.removeEventListener(evtType, handleMessage as EventListener);
      }
      source.close();
    };
  }, [studioId, generation]);

  return { isLiveConnected: Boolean(studioId && connectedStudioId === studioId) };
}
