'use client';

import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { SmartPaperCrop } from '@snapprint/contracts';
import { computeStandardCardCrop, deriveStandardCardTransform } from '@snapprint/domain';
import * as sg from './smart-paper-gesture-helpers';
import { DEFAULT_VISUAL_CROP } from './smart-paper-layout-mutations';
import { safeCapturePointer } from './smart-paper-ui-helpers';

function useLatestRaf<T>(apply: (value: T) => void) {
  const pendingRef = useRef<T | null>(null);
  const rafRef = useRef<number | null>(null);
  const cancel = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };
  useEffect(() => cancel, []);
  return {
    schedule: (val: T) => {
      pendingRef.current = val;
      if (rafRef.current === null) {
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = null;
          if (pendingRef.current !== null) apply(pendingRef.current);
        });
      }
    },
    flush: (fallback?: T): T | undefined => {
      cancel();
      const val = pendingRef.current ?? fallback;
      pendingRef.current = null;
      return val;
    },
  };
}

export function useCropOverlayGestures(initialCrop?: SmartPaperCrop) {
  const [crop, setCrop] = useState<SmartPaperCrop>(initialCrop ?? DEFAULT_VISUAL_CROP);
  const boxRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<sg.CropDragState | null>(null);
  const raf = useLatestRaf<SmartPaperCrop>(setCrop);

  return {
    crop,
    setCrop,
    boxRef,
    startHandleDrag: (e: React.PointerEvent, handle: sg.CropHandle) => {
      const stage = boxRef.current;
      const next = sg.createCropDragState(handle, crop, stage, e);
      if (!stage || !next) return;
      e.preventDefault();
      e.stopPropagation();
      safeCapturePointer(stage, e.pointerId, true);
      dragRef.current = next;
    },
    moveHandleDrag: (e: React.PointerEvent) => {
      const d = dragRef.current;
      if (!d || d.pointerId !== e.pointerId) return;
      e.preventDefault();
      raf.schedule(sg.computeCropDragStep(d, e.clientX, e.clientY));
    },
    endDrag: (e: React.PointerEvent) => {
      if (dragRef.current?.pointerId !== e.pointerId) return;
      if (boxRef.current) safeCapturePointer(boxRef.current, e.pointerId, false);
      const committed = raf.flush();
      if (committed) setCrop(committed);
      dragRef.current = null;
    },
  };
}

export function useCardFramerGestures(
  effW: number,
  effH: number,
  crop: SmartPaperCrop | undefined,
  onChangeCrop: (crop: SmartPaperCrop | undefined) => void
) {
  const [tf, setTf] = useState(() => deriveStandardCardTransform(effW, effH, crop));
  const frameBoxRef = useRef<HTMLDivElement>(null);
  const pointersRef = useRef<Map<number, sg.PointerPoint>>(new Map());
  const gestureRef = useRef<sg.CardGestureState>({ drag: null, pinch: null });
  const raf = useLatestRaf<{ panX: number; panY: number; zoom: number }>(setTf);
  const commitAuthoritative = (panX: number, panY: number, zoom: number) => {
    const next = sg.clampCardTransform(panX, panY, zoom);
    setTf(next);
    onChangeCrop(computeStandardCardCrop(effW, effH, next.panX, next.panY, next.zoom));
  };
  const stateRef = useRef({ tf, commitAuthoritative });
  stateRef.current = { tf, commitAuthoritative };

  useEffect(
    () =>
      sg.bindCardWheelZoom(frameBoxRef.current, (d) => {
        const { tf: cur, commitAuthoritative: apply } = stateRef.current;
        apply(cur.panX, cur.panY, cur.zoom + d);
      }),
    []
  );

  return {
    tf,
    frameBoxRef,
    activeCrop: computeStandardCardCrop(effW, effH, tf.panX, tf.panY, tf.zoom),
    commitAuthoritative,
    onPointer: (phase: 'down' | 'move' | 'up', e: React.PointerEvent) => {
      if (phase === 'down') (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      const next = sg.handleCardPointer(
        phase,
        pointersRef.current,
        gestureRef.current,
        e.pointerId,
        e.clientX,
        e.clientY,
        tf
      );
      if (phase === 'move' && next) raf.schedule(next);
      else if (phase === 'up') {
        const committed = raf.flush(tf)!;
        commitAuthoritative(committed.panX, committed.panY, committed.zoom);
      }
    },
  };
}

export function useElementBoxSize(ref: React.RefObject<HTMLElement | null>, depKey: string) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => sg.observeElementBox(ref.current, setSize), [ref, depKey]);
  return size;
}

export function useAdjustDialogPaperBudget(
  ref: React.RefObject<HTMLElement | null>,
  depKey: string
) {
  useEffect(() => sg.observeAdjustDialogBudget(ref.current), [ref, depKey]);
}
