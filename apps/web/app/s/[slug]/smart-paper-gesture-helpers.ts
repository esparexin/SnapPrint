import type React from 'react';
import { SmartPaperCrop, SmartPaperLayout } from '@snapprint/contracts';
import {
  clampPlacementPosition,
  getEffectivePlacementDimensions,
  resizeVisualPlacement,
} from '@snapprint/domain';
import { computeDraggedPlacementMm } from './smart-paper-ui-helpers';

export type CropHandle = 'nw' | 'ne' | 'sw' | 'se';
export type PlacementItem = SmartPaperLayout['placements'][number];
export interface PointerPoint {
  x: number;
  y: number;
}
export type PlacementGestureMode =
  | { kind: 'drag'; index: number; startX: number; startY: number; origX: number; origY: number }
  | { kind: 'resize'; index: number; startX: number; startY: number; base: PlacementItem }
  | { kind: 'pinch'; index: number; startDist: number; base: PlacementItem };

const ARROW_DELTAS: Record<string, readonly [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

export const computePointerDistance = (a: PointerPoint, b: PointerPoint): number =>
  Math.hypot(a.x - b.x, a.y - b.y);

export function clampVisualCrop(crop: SmartPaperCrop): SmartPaperCrop {
  const minSpan = 0.1;
  const xRatio = Math.max(0, Math.min(1 - minSpan, Number(crop.xRatio.toFixed(4))));
  const yRatio = Math.max(0, Math.min(1 - minSpan, Number(crop.yRatio.toFixed(4))));
  const widthRatio = Math.max(minSpan, Math.min(1 - xRatio, Number(crop.widthRatio.toFixed(4))));
  const heightRatio = Math.max(minSpan, Math.min(1 - yRatio, Number(crop.heightRatio.toFixed(4))));
  return { xRatio, yRatio, widthRatio, heightRatio };
}

export function resizeCropByCornerHandle(
  crop: SmartPaperCrop,
  handle: CropHandle,
  dx: number,
  dy: number
): SmartPaperCrop {
  const min = 0.1;
  let left = crop.xRatio;
  let top = crop.yRatio;
  let right = crop.xRatio + crop.widthRatio;
  let bottom = crop.yRatio + crop.heightRatio;
  if (handle.includes('w')) left = Math.max(0, Math.min(right - min, left + dx));
  if (handle.includes('e')) right = Math.min(1, Math.max(left + min, right + dx));
  if (handle.includes('n')) top = Math.max(0, Math.min(bottom - min, top + dy));
  if (handle.includes('s')) bottom = Math.min(1, Math.max(top + min, bottom + dy));
  return clampVisualCrop({
    xRatio: left,
    yRatio: top,
    widthRatio: right - left,
    heightRatio: bottom - top,
  });
}

export function computePlacementKeyPatch(
  key: string,
  shiftKey: boolean,
  p: PlacementItem,
  paperW: number,
  paperH: number
): Partial<PlacementItem> | null {
  const arrow = ARROW_DELTAS[key];
  if (arrow) {
    const step = shiftKey ? 1 : 5;
    return clampPlacementPosition(
      p,
      paperW,
      paperH,
      p.xMm + arrow[0] * step,
      p.yMm + arrow[1] * step
    );
  }
  if (
    p.frameMode !== 'standard_card' &&
    (key === '+' || key === '=' || key === '-' || key === '_')
  ) {
    return resizeVisualPlacement(p, paperW, paperH, key === '+' || key === '=' ? 1.08 : 0.92);
  }
  return null;
}

export function getRotatedPlacementInnerStyle(p: PlacementItem): React.CSSProperties {
  const eff = getEffectivePlacementDimensions(p);
  return {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: `${(p.widthMm / Math.max(0.01, eff.widthMm)) * 100}%`,
    height: `${(p.heightMm / Math.max(0.01, eff.heightMm)) * 100}%`,
    overflow: 'hidden',
    transform: `translate(-50%, -50%) rotate(${p.rotationDegrees}deg)`,
    pointerEvents: 'none',
  };
}

export function computeCornerResizePatch(
  base: PlacementItem,
  paperW: number,
  paperH: number,
  canvasWidthPx: number,
  canvasHeightPx: number,
  dxPx: number,
  dyPx: number
): Partial<PlacementItem> {
  const eff = getEffectivePlacementDimensions(base);
  const dxMm = (dxPx / Math.max(1, canvasWidthPx)) * paperW;
  const dyMm = (dyPx / Math.max(1, canvasHeightPx)) * paperH;
  const diagSq = Math.max(1, eff.widthMm * eff.widthMm + eff.heightMm * eff.heightMm);
  const scale = Math.max(0.05, 1 + (dxMm * eff.widthMm + dyMm * eff.heightMm) / diagSq);
  return resizeVisualPlacement(base, paperW, paperH, scale);
}

export function computeCardFramerKeyDelta(key: string, panX: number, panY: number, zoom: number) {
  const arrow = ARROW_DELTAS[key];
  if (arrow) return { panX: panX + arrow[0] * 0.15, panY: panY + arrow[1] * 0.15, zoom };
  if (key === '+' || key === '=') return { panX, panY, zoom: zoom + 0.2 };
  if (key === '-' || key === '_') return { panX, panY, zoom: zoom - 0.2 };
  return null;
}

export function clampCardTransform(panX: number, panY: number, zoom: number) {
  return {
    panX: Math.max(-1, Math.min(1, panX)),
    panY: Math.max(-1, Math.min(1, panY)),
    zoom: Math.max(1, Math.min(4, zoom)),
  };
}

export interface CardGestureState {
  pinch: { dist: number; startZoom: number } | null;
  drag: { x: number; y: number; startPanX: number; startPanY: number } | null;
}

export function handleCardPointer(
  phase: 'down' | 'move' | 'up',
  pointers: Map<number, PointerPoint>,
  gesture: CardGestureState,
  pointerId: number,
  x: number,
  y: number,
  tf: { panX: number; panY: number; zoom: number }
) {
  if (phase === 'up') {
    pointers.delete(pointerId);
    if (pointers.size < 2) gesture.pinch = null;
    if (pointers.size === 0) gesture.drag = null;
    return null;
  }
  pointers.set(pointerId, { x, y });
  const pts = Array.from(pointers.values());
  if (phase === 'down') {
    if (pts.length === 2 && pts[0] && pts[1]) {
      gesture.pinch = { dist: computePointerDistance(pts[0], pts[1]), startZoom: tf.zoom };
      gesture.drag = null;
    } else {
      gesture.pinch = null;
      gesture.drag = { x, y, startPanX: tf.panX, startPanY: tf.panY };
    }
    return null;
  }
  if (pts.length === 2 && gesture.pinch && pts[0] && pts[1]) {
    return clampCardTransform(
      tf.panX,
      tf.panY,
      gesture.pinch.startZoom *
        (computePointerDistance(pts[0], pts[1]) / Math.max(1, gesture.pinch.dist))
    );
  }
  if (!gesture.drag) return null;
  return clampCardTransform(
    gesture.drag.startPanX + (gesture.drag.x - x) / 100,
    gesture.drag.startPanY + (gesture.drag.y - y) / 100,
    tf.zoom
  );
}

export function createPlacementDragOrPinch(
  pointers: Map<number, PointerPoint>,
  index: number,
  x: number,
  y: number,
  p: PlacementItem
) {
  if (pointers.size === 2) {
    const [a, b] = Array.from(pointers.values());
    if (a && b)
      return { kind: 'pinch' as const, index, startDist: computePointerDistance(a, b), base: p };
  }
  return { kind: 'drag' as const, index, startX: x, startY: y, origX: p.xMm, origY: p.yMm };
}

export function resolvePlacementPointerPatch(
  mode: PlacementGestureMode,
  pointers: Map<number, PointerPoint>,
  target: PlacementItem | undefined,
  paperW: number,
  paperH: number,
  x: number,
  y: number,
  rect: { width: number; height: number }
): { index: number; patch: Partial<PlacementItem> } | null {
  if (mode.kind === 'pinch' && pointers.size === 2) {
    const [a, b] = Array.from(pointers.values());
    if (a && b && mode.base.frameMode !== 'standard_card') {
      return {
        index: mode.index,
        patch: resizeVisualPlacement(
          mode.base,
          paperW,
          paperH,
          computePointerDistance(a, b) / Math.max(1, mode.startDist)
        ),
      };
    }
    return null;
  }
  if (!target) return null;
  if (mode.kind === 'drag')
    return {
      index: mode.index,
      patch: computeDraggedPlacementMm(target, paperW, paperH, mode, x, y, rect.width, rect.height),
    };
  if (mode.kind === 'resize')
    return {
      index: mode.index,
      patch: computeCornerResizePatch(
        mode.base,
        paperW,
        paperH,
        rect.width,
        rect.height,
        x - mode.startX,
        y - mode.startY
      ),
    };
  return null;
}
