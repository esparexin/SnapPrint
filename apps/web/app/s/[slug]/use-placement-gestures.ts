'use client';

import { useRef } from 'react';
import { SmartPaperLayout } from '@snapprint/contracts';
import {
  createPlacementDragOrPinch,
  PlacementGestureMode,
  PointerPoint,
  resolvePlacementPointerPatch,
} from './smart-paper-gesture-helpers';
import { safeCapturePointer } from './smart-paper-ui-helpers';

export function usePlacementGestures(
  layout: SmartPaperLayout,
  paperWidthMm: number,
  paperHeightMm: number,
  updatePlacement: (index: number, patch: Partial<SmartPaperLayout['placements'][number]>) => void,
  onSelect: (index: number) => void
) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const pointersRef = useRef<Map<number, PointerPoint>>(new Map());
  const modeRef = useRef<PlacementGestureMode | null>(null);
  const captureRef = useRef<{ el: Element; pointerId: number } | null>(null);

  const releaseCapture = (pointerId: number) => {
    if (captureRef.current?.pointerId === pointerId) {
      safeCapturePointer(captureRef.current.el, pointerId, false);
      captureRef.current = null;
    }
  };

  return {
    canvasRef,
    handleMove: (e: React.PointerEvent) => {
      if (pointersRef.current.has(e.pointerId)) {
        pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      }
      if (!modeRef.current || !canvasRef.current) return;
      const res = resolvePlacementPointerPatch(
        modeRef.current,
        pointersRef.current,
        layoutRef.current.placements[modeRef.current.index],
        paperWidthMm,
        paperHeightMm,
        e.clientX,
        e.clientY,
        canvasRef.current.getBoundingClientRect()
      );
      if (res) updatePlacement(res.index, res.patch);
    },
    handleUp: (e: React.PointerEvent) => {
      releaseCapture(e.pointerId);
      pointersRef.current.delete(e.pointerId);
      if (pointersRef.current.size < 2 && modeRef.current?.kind === 'pinch') modeRef.current = null;
      if (pointersRef.current.size === 0) modeRef.current = null;
    },
    onTileDown: (
      e: React.PointerEvent,
      index: number,
      p: SmartPaperLayout['placements'][number]
    ) => {
      onSelect(index);
      safeCapturePointer(e.currentTarget, e.pointerId, true);
      captureRef.current = { el: e.currentTarget, pointerId: e.pointerId };
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      modeRef.current = createPlacementDragOrPinch(
        pointersRef.current,
        index,
        e.clientX,
        e.clientY,
        p
      );
    },
    onResizeDown: (
      e: React.PointerEvent,
      index: number,
      p: SmartPaperLayout['placements'][number]
    ) => {
      e.stopPropagation();
      e.preventDefault();
      safeCapturePointer(e.currentTarget, e.pointerId, true);
      captureRef.current = { el: e.currentTarget, pointerId: e.pointerId };
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      modeRef.current = {
        kind: 'resize',
        index,
        startX: e.clientX,
        startY: e.clientY,
        base: { ...p },
      };
    },
  };
}
