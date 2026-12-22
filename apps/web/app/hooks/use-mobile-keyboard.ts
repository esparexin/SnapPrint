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
    let settleTimerId: ReturnType<typeof setTimeout> | null = null;

    const readCoarsePointer = () => window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const clearSettleTimer = () => {
      if (settleTimerId !== null) {
        clearTimeout(settleTimerId);
        settleTimerId = null;
      }
    };
    const cancelPendingReveal = () => {
      pendingRevealEl = null;
      clearSettleTimer();
    };
    const armRevealWindow = (target: HTMLElement) => {
      pendingRevealEl = target;
      clearSettleTimer();
      settleTimerId = setTimeout(() => {
        settleTimerId = null;
        pendingRevealEl = null;
      }, 600);
    };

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
        revealElementInVisualViewport(pendingRevealEl);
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
        cancelPendingReveal();
        syncKeyboardState(false);
        return;
      }
      armRevealWindow(target);
      scheduleFocusCheck(true);
    };

    const handleFocusOut = (e: FocusEvent) => {
      const next = e.relatedTarget as Element | null;
      if (isTextEntryElement(next)) {
        armRevealWindow(next);
        scheduleFocusCheck(true);
        return;
      }
      cancelPendingReveal();
      scheduleFocusCheck(false);
    };

    const handleViewportResize = () => syncKeyboardState(Boolean(pendingRevealEl));
    const handleViewportScroll = () => syncKeyboardState(false);

    document.addEventListener('focusin', handleFocusIn, true);
    document.addEventListener('focusout', handleFocusOut, true);
    window.addEventListener('resize', handleViewportResize);
    window.visualViewport?.addEventListener('resize', handleViewportResize);
    window.visualViewport?.addEventListener('scroll', handleViewportScroll);
    window.addEventListener('touchmove', cancelPendingReveal, { passive: true });
    window.addEventListener('wheel', cancelPendingReveal, { passive: true });

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      clearSettleTimer();
      document.removeEventListener('focusin', handleFocusIn, true);
      document.removeEventListener('focusout', handleFocusOut, true);
      window.removeEventListener('resize', handleViewportResize);
      window.visualViewport?.removeEventListener('resize', handleViewportResize);
      window.visualViewport?.removeEventListener('scroll', handleViewportScroll);
      window.removeEventListener('touchmove', cancelPendingReveal);
      window.removeEventListener('wheel', cancelPendingReveal);
    };
  }, []);

  return isKeyboardOpen;
}
