import { useCallback, useEffect, useRef, useState } from 'react';
import { StudioRealtimeEvent } from '@snapprint/contracts';
import { claimCrossTabNotification } from '../../src/portal-notifications';
import {
  isSoundAlertsMuted,
  playAlertWarningBeep,
  playNewOrderBeep,
  playPrintExecutedBeep,
  setSoundAlertsMuted,
  unlockSoundAlerts,
} from '../../src/sound-alerts';

export function useOrderSoundAlerts(studioId?: string) {
  const [muted, setMuted] = useState<boolean>(() => isSoundAlertsMuted());
  const seenEventIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    seenEventIdsRef.current.clear();
  }, [studioId]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const unlock = () => unlockSoundAlerts();
    window.addEventListener('pointerdown', unlock, { once: true, passive: true });
    window.addEventListener('keydown', unlock, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      setSoundAlertsMuted(next);
      if (!next) unlockSoundAlerts();
      return next;
    });
  }, []);

  const handleRealtimeEvent = useCallback((evt: StudioRealtimeEvent) => {
    if (seenEventIdsRef.current.has(evt.eventId)) return;
    seenEventIdsRef.current.add(evt.eventId);
    if (seenEventIdsRef.current.size > 300) {
      seenEventIdsRef.current.clear();
      seenEventIdsRef.current.add(evt.eventId);
    }
    if (!claimCrossTabNotification(`sound:${evt.eventId}`)) return;

    if (evt.type === 'order.created') {
      playNewOrderBeep();
    } else if (
      evt.type === 'print_job.updated' &&
      (evt.jobStatus === 'failed' || evt.jobStatus === 'stalled')
    ) {
      playAlertWarningBeep();
    } else if (
      evt.type === 'order.payment_paid' ||
      (evt.type === 'print_job.updated' &&
        (evt.jobStatus === 'pending' || evt.jobStatus === 'processing'))
    ) {
      playPrintExecutedBeep();
    }
  }, []);

  return { muted, toggleMute, handleRealtimeEvent };
}
