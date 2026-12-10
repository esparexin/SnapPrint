'use client';

import { useEffect, useRef, useState } from 'react';
import { SmartPaperLayout } from '@snapprint/contracts';
import { ResizeCorner } from '@snapprint/domain';
import {
  computeCommittedRotationPatch,
  createRotateGestureMode,
  PlacementGestureMode,
  resolvePlacementTransientState,
} from './smart-paper-gesture-helpers';
import { safeCapturePointer } from './smart-paper-ui-helpers';

type Placement = SmartPaperLayout['placements'][number];

export interface TransientPlacementState {
  index: number;
  patch: Partial<Placement>;
  visualRotateDeltaDeg?: number;
}

export function usePlacementGestures(
  layout: SmartPaperLayout,
  paperWidthMm: number,
  paperHeightMm: number,
  commitPlacement: (index: number, patch: Partial<Placement>) => void,
  onSelect: (index: number) => void
) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const modeRef = useRef<PlacementGestureMode | null>(null);
  const rectRef = useRef<{ width: number; height: number } | null>(null);
  const captureRef = useRef<{ el: Element; pointerId: number } | null>(null);
  const pendingPointRef = useRef<{ x: number; y: number } | null>(null);
  const latestTransientRef = useRef<TransientPlacementState | null>(null);
  const rafRef = useRef<number | null>(null);
  const [transient, setTransient] = useState<TransientPlacementState | null>(null);

  const cancelPendingRaf = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  };
  useEffect(() => () => cancelPendingRaf(), []);

  const applyFrame = () => {
    rafRef.current = null;
    const mode = modeRef.current;
    const pt = pendingPointRef.current;
    const rect = rectRef.current;
    if (!mode || !pt || !rect) return;
    const next = resolvePlacementTransientState(
      mode,
      layoutRef.current.placements[mode.index],
      paperWidthMm,
      paperHeightMm,
      pt.x,
      pt.y,
      rect
    );
    if (next) {
      latestTransientRef.current = next;
      setTransient(next);
    }
  };

  const endGesture = (e: React.PointerEvent, cancelled: boolean) => {
    if (captureRef.current?.pointerId === e.pointerId) {
      safeCapturePointer(captureRef.current.el, e.pointerId, false);
      captureRef.current = null;
    }
    cancelPendingRaf();
    const mode = modeRef.current;
    if (!mode) return;
    modeRef.current = null;
    rectRef.current = null;
    const finalPt = pendingPointRef.current ?? { x: e.clientX, y: e.clientY };
    pendingPointRef.current = null;
    const last = latestTransientRef.current;
    latestTransientRef.current = null;
    setTransient(null);
    if (cancelled) return;
    if (mode.kind === 'rotate') {
      const rotPatch = computeCommittedRotationPatch(mode, finalPt, paperWidthMm, paperHeightMm);
      if (rotPatch) commitPlacement(mode.index, rotPatch);
      return;
    }
    if (last && Object.keys(last.patch).length > 0) commitPlacement(last.index, last.patch);
  };

  const startGesture = (e: React.PointerEvent, mode: PlacementGestureMode) => {
    if (!canvasRef.current) return;
    const r = canvasRef.current.getBoundingClientRect();
    rectRef.current = { width: r.width, height: r.height };
    safeCapturePointer(e.currentTarget, e.pointerId, true);
    captureRef.current = { el: e.currentTarget, pointerId: e.pointerId };
    modeRef.current = mode;
    pendingPointRef.current = { x: e.clientX, y: e.clientY };
    latestTransientRef.current = null;
  };

  return {
    canvasRef,
    transient,
    handleMove: (e: React.PointerEvent) => {
      if (!modeRef.current || captureRef.current?.pointerId !== e.pointerId) return;
      pendingPointRef.current = { x: e.clientX, y: e.clientY };
      if (rafRef.current === null) rafRef.current = requestAnimationFrame(applyFrame);
    },
    handleUp: (e: React.PointerEvent) => endGesture(e, false),
    handleCancel: (e: React.PointerEvent) => endGesture(e, true),
    onTileDown: (e: React.PointerEvent, index: number, p: Placement) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      onSelect(index);
      const { clientX: startX, clientY: startY } = e;
      startGesture(e, { kind: 'drag', index, startX, startY, origX: p.xMm, origY: p.yMm });
    },
    onResizeDown: (e: React.PointerEvent, index: number, p: Placement, corner: ResizeCorner) => {
      e.stopPropagation();
      e.preventDefault();
      startGesture(e, {
        kind: 'resize',
        index,
        corner,
        startX: e.clientX,
        startY: e.clientY,
        base: { ...p },
      });
    },
    onRotateDown: (
      e: React.PointerEvent,
      index: number,
      p: Placement,
      tileEl: HTMLElement | null
    ) => {
      e.stopPropagation();
      e.preventDefault();
      const box = (
        tileEl ?? (e.currentTarget.parentElement as HTMLElement | null)
      )?.getBoundingClientRect();
      if (box) startGesture(e, createRotateGestureMode(index, p, box, e.clientX, e.clientY));
    },
  };
}
