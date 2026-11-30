'use client';

import { useEffect, useState } from 'react';
import { fetchStudioDevices } from '../../src/printer-client';

export function usePcAgentStatus(activeStudioId?: string): boolean {
  const [isPcBound, setIsPcBound] = useState(false);

  useEffect(() => {
    let mounted = true;
    let isChecking = false;
    if (!activeStudioId) {
      setIsPcBound(false);
      return;
    }

    const checkDevices = async () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (isChecking) return;
      isChecking = true;
      try {
        const res = await fetchStudioDevices(activeStudioId);
        if (mounted) {
          setIsPcBound(res.devices.some((d) => d.status === 'active'));
        }
      } catch {
        // Ignore background polling errors
      } finally {
        isChecking = false;
      }
    };

    checkDevices();
    const timer = setInterval(checkDevices, 15_000);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [activeStudioId]);

  return isPcBound;
}
