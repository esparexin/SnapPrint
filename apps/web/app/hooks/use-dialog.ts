'use client';

import React, { useEffect, useRef } from 'react';
import {
  focusInitialDialogTarget,
  getActiveDialogStack,
  getOpenDialogCount,
  handleDialogTabTrap,
  isTopDialog,
  lockScroll,
  popDialogFromStack,
  pushDialogToStack,
  resetDialogStateForTests,
  restorePreviousFocus,
  unlockScroll,
} from '../../src/dialog-focus';

export {
  getActiveDialogStack,
  getOpenDialogCount,
  lockScroll,
  popDialogFromStack,
  pushDialogToStack,
  resetDialogStateForTests,
  unlockScroll,
};

export interface UseDialogOptions {
  isOpen: boolean;
  onClose: () => void;
  dialogId?: string;
  containerRef?: React.RefObject<HTMLElement | null>;
  closeOnEscape?: boolean;
  closeOnBackdropClick?: boolean;
  enableSwipeDown?: boolean;
  swipeThreshold?: number;
}

export function useDialog({
  isOpen,
  onClose,
  dialogId,
  containerRef,
  closeOnEscape = true,
  closeOnBackdropClick = true,
  enableSwipeDown = false,
  swipeThreshold = 75,
}: UseDialogOptions) {
  const touchStartY = useRef<number | null>(null);
  const touchCurrentY = useRef<number | null>(null);
  const idRef = useRef<string>(dialogId || `dialog_${Math.random().toString(36).slice(2, 9)}`);

  useEffect(() => {
    if (!isOpen) return;
    const currentId = idRef.current;
    const previousFocus =
      typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
    pushDialogToStack(currentId);
    lockScroll();
    const rafId =
      typeof requestAnimationFrame === 'function'
        ? requestAnimationFrame(() => focusInitialDialogTarget(containerRef?.current ?? null))
        : undefined;
    return () => {
      if (rafId !== undefined && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
      popDialogFromStack(currentId);
      unlockScroll();
      restorePreviousFocus(previousFocus);
    };
  }, [isOpen, containerRef]);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined') return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!isTopDialog(idRef.current)) return;
      if (event.key === 'Tab') {
        handleDialogTabTrap(event, containerRef?.current ?? null);
        return;
      }
      if (closeOnEscape && (event.key === 'Escape' || event.key === 'Esc')) {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, closeOnEscape, onClose, containerRef]);

  const handleBackdropClick = (e: React.MouseEvent<HTMLElement>) => {
    if (closeOnBackdropClick && e.target === e.currentTarget) {
      e.stopPropagation();
      onClose();
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (!enableSwipeDown || e.touches.length !== 1) return;
    touchStartY.current = e.touches[0].clientY;
    touchCurrentY.current = e.touches[0].clientY;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLElement>) => {
    if (!enableSwipeDown || touchStartY.current === null || e.touches.length !== 1) return;
    touchCurrentY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = () => {
    if (enableSwipeDown && touchStartY.current !== null && touchCurrentY.current !== null) {
      if (touchCurrentY.current - touchStartY.current > swipeThreshold) onClose();
    }
    touchStartY.current = null;
    touchCurrentY.current = null;
  };

  const swipeHandlers = {
    onTouchStart: handleTouchStart,
    onTouchMove: handleTouchMove,
    onTouchEnd: handleTouchEnd,
  };

  return { handleBackdropClick, swipeHandlers, headerSwipeHandlers: swipeHandlers };
}
