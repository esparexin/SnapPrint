'use client';

import { useEffect, useState } from 'react';

export const SEARCH_DEBOUNCE_MS = 250;

export function useDebouncedValue(value: string, delayMs: number = SEARCH_DEBOUNCE_MS) {
  const trimmed = value.trim();
  const [debouncedValue, setDebouncedValue] = useState(trimmed);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedValue(trimmed), delayMs);
    return () => clearTimeout(timer);
  }, [trimmed, delayMs]);

  return {
    debouncedValue,
    pending: trimmed !== debouncedValue,
    commitImmediate: (nextValue: string) => setDebouncedValue(nextValue.trim()),
  };
}
