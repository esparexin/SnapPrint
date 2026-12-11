import type React from 'react';
import { SmartPaperLayout } from '@snapprint/contracts';
import {
  clampPlacementPosition,
  getEffectivePlacementDimensions,
  ResizeCorner,
  resizeVisualPlacement,
  resizeVisualPlacementFromCorner,
  rotatePlacementWithClamp,
} from '@snapprint/domain';
import { ARROW_DELTAS } from './smart-paper-subeditor-gestures';
import { computeDraggedPlacementMm } from './smart-paper-ui-helpers';

export * from './smart-paper-subeditor-gestures';
export const RESIZE_HANDLE_MIN_SIZE_PX = 44;
export const RESIZE_CORNER_DEFS: ReadonlyArray<{ id: ResizeCorner; label: string; cls: string }> = [
  { id: 'nw', label: 'Resize from top-left corner', cls: 'sf-resize-handle sf-resize-handle--nw' },
  {
    id: 'sw',
    label: 'Resize from bottom-left corner',
    cls: 'sf-resize-handle sf-resize-handle--sw',
  },
  {
    id: 'se',
    label: 'Resize from bottom-right corner',
    cls: 'sf-resize-handle sf-resize-handle--se',
  },
];
export type PlacementItem = SmartPaperLayout['placements'][number];
export interface PointerPoint {
  x: number;
  y: number;
}
export type PlacementGestureMode =
  | { kind: 'drag'; index: number; startX: number; startY: number; origX: number; origY: number }
  | {
      kind: 'resize';
      index: number;
      corner: ResizeCorner;
      startX: number;
      startY: number;
      base: PlacementItem;
    }
  | {
      kind: 'rotate';
      index: number;
      centerX: number;
      centerY: number;
      startAngleDeg: number;
      startX: number;
      startY: number;
      base: PlacementItem;
    };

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
  if (key === 'r' || key === 'R') {
    const nextRot = ((p.rotationDegrees + 90) % 360) as 0 | 90 | 180 | 270;
    return rotatePlacementWithClamp(p, paperW, paperH, nextRot);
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
  dyPx: number,
  corner: ResizeCorner = 'se'
): Partial<PlacementItem> {
  const dxMm = (dxPx / Math.max(1, canvasWidthPx)) * paperW;
  const dyMm = (dyPx / Math.max(1, canvasHeightPx)) * paperH;
  return resizeVisualPlacementFromCorner(base, paperW, paperH, corner, dxMm, dyMm);
}

export function computeRotationAngleDeg(
  centerX: number,
  centerY: number,
  x: number,
  y: number
): number {
  return (Math.atan2(y - centerY, x - centerX) * 180) / Math.PI;
}

export function snapQuarterTurnDegrees(
  baseRotation: 0 | 90 | 180 | 270,
  deltaDeg: number
): 0 | 90 | 180 | 270 {
  const total = (((baseRotation + deltaDeg) % 360) + 360) % 360;
  return ((Math.round(total / 90) * 90) % 360) as 0 | 90 | 180 | 270;
}

export function resolvePlacementTransientState(
  mode: PlacementGestureMode,
  target: PlacementItem | undefined,
  paperW: number,
  paperH: number,
  x: number,
  y: number,
  rect: { width: number; height: number }
): { index: number; patch: Partial<PlacementItem>; visualRotateDeltaDeg?: number } | null {
  if (!target) return null;
  if (mode.kind === 'drag') {
    return {
      index: mode.index,
      patch: computeDraggedPlacementMm(target, paperW, paperH, mode, x, y, rect.width, rect.height),
    };
  }
  if (mode.kind === 'resize') {
    return {
      index: mode.index,
      patch: computeCornerResizePatch(
        mode.base,
        paperW,
        paperH,
        rect.width,
        rect.height,
        x - mode.startX,
        y - mode.startY,
        mode.corner
      ),
    };
  }
  const deltaDeg = computeRotationAngleDeg(mode.centerX, mode.centerY, x, y) - mode.startAngleDeg;
  return { index: mode.index, patch: {}, visualRotateDeltaDeg: deltaDeg };
}

export function computeCommittedRotationPatch(
  mode: Extract<PlacementGestureMode, { kind: 'rotate' }>,
  finalPt: PointerPoint,
  paperW: number,
  paperH: number
): Partial<PlacementItem> | null {
  const moved = Math.hypot(finalPt.x - mode.startX, finalPt.y - mode.startY);
  const deltaDeg =
    moved < 4
      ? 90
      : computeRotationAngleDeg(mode.centerX, mode.centerY, finalPt.x, finalPt.y) -
        mode.startAngleDeg;
  const snapped = snapQuarterTurnDegrees(mode.base.rotationDegrees, deltaDeg);
  return snapped !== mode.base.rotationDegrees
    ? rotatePlacementWithClamp(mode.base, paperW, paperH, snapped)
    : null;
}

export function createRotateGestureMode(
  index: number,
  base: PlacementItem,
  box: DOMRect,
  clientX: number,
  clientY: number
): PlacementGestureMode {
  const centerX = box.left + box.width / 2;
  const centerY = box.top + box.height / 2;
  return {
    kind: 'rotate',
    index,
    centerX,
    centerY,
    startAngleDeg: computeRotationAngleDeg(centerX, centerY, clientX, clientY),
    startX: clientX,
    startY: clientY,
    base: { ...base },
  };
}

export function getInCanvasAddBox(
  region: { xMm: number; yMm: number; widthMm: number; heightMm: number } | null | undefined,
  paperW: number,
  paperH: number,
  canvasPx: { width: number; height: number }
) {
  if (!region) return null;
  if (
    (region.widthMm / paperW) * canvasPx.width < 96 ||
    (region.heightMm / paperH) * canvasPx.height < RESIZE_HANDLE_MIN_SIZE_PX + 12
  ) {
    return null;
  }
  return {
    left: `calc(${(region.xMm / paperW) * 100}% + 4px)`,
    top: `calc(${(region.yMm / paperH) * 100}% + 4px)`,
    width: `calc(${(region.widthMm / paperW) * 100}% - 8px)`,
    height: `calc(${(region.heightMm / paperH) * 100}% - 8px)`,
  };
}
