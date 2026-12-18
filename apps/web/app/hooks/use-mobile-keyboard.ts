'use client';

import { useEffect, useState } from 'react';
import {
  detectSoftwareKeyboardOpen,
  isTextEntryElement,
  revealElementInVisualViewport,
} from '../../src/viewport-keyboard';

export function useMobileKeyboard(): boolean {
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return undefined;

    let baselineWidth = window.innerWidth;
    let baselineHeight = Math.max(window.innerHeight, window.visualViewport?.height ?? 0);
    let pendingRevealEl: HTMLElement | null = null;
    let rafId: number | null = null;

    const readCoarsePointer = () => window.matchMedia?.('(pointer: coarse)').matches ?? false;

    const syncKeyboardState = (shouldAttemptReveal: boolean) => {
      const active = document.activeElement;
      const isEditableFocused = isTextEntryElement(active);
      const vv = window.visualViewport;
      const width = window.innerWidth;
      const layoutHeight = window.innerHeight;
      const visualHeight = vv?.height ?? layoutHeight;
      const visualScale = vv?.scale ?? 1;

      if (Math.abs(width - baselineWidth) > 2) {
        baselineWidth = width;
        baselineHeight = Math.max(layoutHeight, visualHeight);
      } else if (!isEditableFocused) {
        baselineHeight = Math.max(layoutHeight, visualHeight);
      }

      const nextOpen = detectSoftwareKeyboardOpen({
        isEditableFocused,
        layoutHeight,
        visualHeight,
        visualScale,
        baselineHeight,
        isCoarsePointer: readCoarsePointer(),
      });
      setIsKeyboardOpen((prev) => (prev === nextOpen ? prev : nextOpen));

      if (shouldAttemptReveal && pendingRevealEl && pendingRevealEl === active) {
        revealElementInVisualViewport(pendingRevealEl, nextOpen);
        if (nextOpen) {
          pendingRevealEl = null;
        }
      }
    };

    const scheduleFocusCheck = (shouldReveal: boolean) => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = null;
        syncKeyboardState(shouldReveal);
      });
    };

    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target as Element | null;
      if (!isTextEntryElement(target)) {
        pendingRevealEl = null;
        syncKeyboardState(false);
        return;
      }
      pendingRevealEl = target;
      scheduleFocusCheck(true);
    };

    const handleFocusOut = (e: FocusEvent) => {
      const next = e.relatedTarget as Element | null;
      if (isTextEntryElement(next)) {
        pendingRevealEl = next;
        scheduleFocusCheck(true);
        return;
      }
      pendingRevealEl = null;
      scheduleFocusCheck(false);
    };

    const handleViewportChange = () => syncKeyboardState(Boolean(pendingRevealEl));
    const cancelPendingReveal = () => {
      pendingRevealEl = null;
    };

    document.addEventListener('focusin', handleFocusIn, true);
    document.addEventListener('focusout', handleFocusOut, true);
    window.addEventListener('resize', handleViewportChange);
    window.visualViewport?.addEventListener('resize', handleViewportChange);
    window.visualViewport?.addEventListener('scroll', handleViewportChange);
    window.addEventListener('touchmove', cancelPendingReveal, { passive: true });
    window.addEventListener('wheel', cancelPendingReveal, { passive: true });

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      document.removeEventListener('focusin', handleFocusIn, true);
      document.removeEventListener('focusout', handleFocusOut, true);
      window.removeEventListener('resize', handleViewportChange);
      window.visualViewport?.removeEventListener('resize', handleViewportChange);
      window.visualViewport?.removeEventListener('scroll', handleViewportChange);
      window.removeEventListener('touchmove', cancelPendingReveal);
      window.removeEventListener('wheel', cancelPendingReveal);
    };
  }, []);

  return isKeyboardOpen;
}
