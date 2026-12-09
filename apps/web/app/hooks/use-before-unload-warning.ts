'use client';

import { useEffect } from 'react';

/**
 * Registers a browser-native `beforeunload` confirmation prompt while `enabled` is true.
 */
export function useBeforeUnloadWarning(enabled: boolean): void {
  useEffect(() => {
    if (
      !enabled ||
      typeof window === 'undefined' ||
      typeof window.addEventListener !== 'function'
    ) {
      return;
    }

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
        window.removeEventListener('beforeunload', handleBeforeUnload);
      }
    };
  }, [enabled]);
}
