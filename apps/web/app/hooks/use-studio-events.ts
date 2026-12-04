import { useEffect, useRef, useState } from 'react';
import { StudioRealtimeEvent, StudioRealtimeEventSchema } from '@snapprint/contracts';
import { getStudioEventsUrl } from '../../src/print-queue-client';

const EVENT_TYPES = [
  'connected',
  'order.created',
  'order.payment_paid',
  'order.status_changed',
  'print_job.updated',
  'printer.status_changed',
] as const;

export function useStudioEvents(
  studioId: string | undefined,
  onEvent: (event: StudioRealtimeEvent) => void
): { isLiveConnected: boolean } {
  const [isLiveConnected, setIsLiveConnected] = useState(false);
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    if (!studioId || typeof window === 'undefined' || typeof EventSource === 'undefined') {
      setIsLiveConnected(false);
      return;
    }

    const source = new EventSource(getStudioEventsUrl(studioId), { withCredentials: true });
    const handleMessage = (raw: MessageEvent<string>) => {
      try {
        const parsed = StudioRealtimeEventSchema.safeParse(JSON.parse(raw.data));
        if (!parsed.success) return;
        if (parsed.data.type === 'connected') {
          setIsLiveConnected(true);
          return;
        }
        onEventRef.current(parsed.data);
      } catch {
        // Ignore malformed SSE frames
      }
    };

    for (const evtType of EVENT_TYPES) {
      source.addEventListener(evtType, handleMessage as EventListener);
    }
    source.onopen = () => setIsLiveConnected(true);
    source.onerror = () => setIsLiveConnected(false);

    return () => {
      setIsLiveConnected(false);
      for (const evtType of EVENT_TYPES) {
        source.removeEventListener(evtType, handleMessage as EventListener);
      }
      source.close();
    };
  }, [studioId]);

  return { isLiveConnected };
}
