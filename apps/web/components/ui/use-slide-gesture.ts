import React, { useCallback, useEffect, useRef } from 'react';
import {
  applySlideTrackVisuals,
  calcSlideMaxDist,
  resetTrackVisuals,
  SlideVisualElements,
} from './slide-to-pay-styles';

interface UseSlideGestureOptions {
  enableOnline: boolean;
  loading: boolean;
  disabled: boolean;
  resetKey: number;
  reducedMotion: boolean;
  onSelectCash: () => void;
  onSelectOnline?: () => void;
  getEls: () => SlideVisualElements;
  trackRef: React.RefObject<HTMLDivElement | null>;
}

export function useSlideGesture({
  enableOnline,
  loading,
  disabled,
  resetKey,
  reducedMotion,
  onSelectCash,
  onSelectOnline,
  getEls,
  trackRef,
}: UseSlideGestureOptions) {
  const dragRef = useRef({ active: false, pointerId: null as number | null, startX: 0, dx: 0 });
  const maxDistRef = useRef(150);
  const submittedRef = useRef(false);
  const onCashRef = useRef(onSelectCash);
  const onOnlineRef = useRef(onSelectOnline);
  onCashRef.current = onSelectCash;
  onOnlineRef.current = onSelectOnline;

  const measureTrack = useCallback(() => {
    maxDistRef.current = calcSlideMaxDist(trackRef.current?.clientWidth || 320, enableOnline);
    return maxDistRef.current;
  }, [enableOnline, trackRef]);

  useEffect(() => {
    measureTrack();
    const el = trackRef.current;
    if (typeof ResizeObserver !== 'undefined' && el) {
      const ro = new ResizeObserver(() => measureTrack());
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measureTrack);
    return () => window.removeEventListener('resize', measureTrack);
  }, [measureTrack, trackRef]);

  const resetPos = useCallback(() => {
    dragRef.current = { active: false, pointerId: null, startX: 0, dx: 0 };
    if (!loading) submittedRef.current = false;
    resetTrackVisuals(getEls(), reducedMotion);
  }, [getEls, loading, reducedMotion]);

  useEffect(() => {
    if (!loading) resetPos();
  }, [loading, resetKey, resetPos]);

  const commitSlide = useCallback(
    (direction: 'cash' | 'online') => {
      if (submittedRef.current || disabled || loading) return;
      submittedRef.current = true;
      const dist = direction === 'cash' && enableOnline ? -maxDistRef.current : maxDistRef.current;
      applySlideTrackVisuals(getEls(), dist, maxDistRef.current, enableOnline, true, reducedMotion);
      if (direction === 'online' && enableOnline) onOnlineRef.current?.();
      else onCashRef.current();
    },
    [disabled, enableOnline, getEls, loading, reducedMotion]
  );

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (disabled || loading || submittedRef.current || dragRef.current.active) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    measureTrack();
    dragRef.current = { active: true, pointerId: e.pointerId, startX: e.clientX, dx: 0 };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    const { handle } = getEls();
    if (handle) handle.style.transition = 'none';
  };

  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    const maxDist = maxDistRef.current;
    const rawDx = e.clientX - d.startX;
    d.dx = enableOnline
      ? Math.max(-maxDist, Math.min(maxDist, rawDx))
      : Math.max(0, Math.min(maxDist, rawDx));
    applySlideTrackVisuals(getEls(), d.dx, maxDist, enableOnline, false, reducedMotion);
  };

  const onPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    d.active = false;
    d.pointerId = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      /* ignore */
    }
    const thresh = maxDistRef.current * 0.75;
    if (enableOnline && d.dx <= -thresh) commitSlide('cash');
    else if (d.dx >= thresh) commitSlide(enableOnline ? 'online' : 'cash');
    else resetPos();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled || loading || submittedRef.current) return;
    const maxDist = measureTrack();
    const step = maxDist * 0.4;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = Math.min(maxDist, dragRef.current.dx + step);
      dragRef.current.dx = next;
      if (next >= maxDist * 0.75) commitSlide(enableOnline ? 'online' : 'cash');
      else applySlideTrackVisuals(getEls(), next, maxDist, enableOnline, true, reducedMotion);
    } else if (e.key === 'ArrowLeft' && enableOnline) {
      e.preventDefault();
      const next = Math.max(-maxDist, dragRef.current.dx - step);
      dragRef.current.dx = next;
      if (next <= -maxDist * 0.75) commitSlide('cash');
      else applySlideTrackVisuals(getEls(), next, maxDist, enableOnline, true, reducedMotion);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      resetPos();
    }
  };

  return { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: resetPos, onKeyDown };
}
