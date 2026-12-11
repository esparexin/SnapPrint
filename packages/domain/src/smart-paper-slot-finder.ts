import {
  PrintableMarginsMm,
  STANDARD_CARD_DIMENSIONS_MM,
  SmartPaperLayout,
} from '@snapprint/contracts';
import { ZERO_PRINTABLE_MARGINS_MM } from './print-geometry.js';
import { getEffectivePlacementDimensions } from './smart-paper-card-framing.js';

type Placement = SmartPaperLayout['placements'][number];
const MIN_FREE_RECT_MM = 25;
const MIN_PLACED_DIM_MM = 20;
const MIN_ADD_REGION_W_MM = 32;
const MIN_ADD_REGION_H_MM = 24;

function roundDown2(n: number): number {
  return Math.max(0.01, Math.floor(n * 100 + 1e-9) / 100);
}

function roundUp2(n: number): number {
  return Math.max(0, Math.ceil(n * 100 - 1e-9) / 100);
}

function overlapsAny(
  existing: ReadonlyArray<{ xMm: number; yMm: number; widthMm: number; heightMm: number }>,
  x: number,
  y: number,
  w: number,
  h: number
): boolean {
  const eps = 1e-4;
  return existing.some(
    (b) =>
      x < b.xMm + b.widthMm - eps &&
      x + w > b.xMm + eps &&
      y < b.yMm + b.heightMm - eps &&
      y + h > b.yMm + eps
  );
}

export function findFreeSlotOnPage(
  existingOnFace: readonly Placement[],
  paperW: number,
  paperH: number,
  aspectRatio: number,
  isCard: boolean
):
  | {
      fits: true;
      xMm: number;
      yMm: number;
      widthMm: number;
      heightMm: number;
      rotationDegrees: 0 | 90;
    }
  | { fits: false } {
  const boxes = existingOnFace.map((p) => {
    const dim = getEffectivePlacementDimensions(p);
    return { xMm: p.xMm, yMm: p.yMm, widthMm: dim.widthMm, heightMm: dim.heightMm };
  });
  const xs = Array.from(
    new Set([0, ...boxes.map((b) => b.xMm), ...boxes.map((b) => b.xMm + b.widthMm), paperW])
  ).sort((a, b) => a - b);
  const ys = Array.from(
    new Set([0, ...boxes.map((b) => b.yMm), ...boxes.map((b) => b.yMm + b.heightMm), paperH])
  ).sort((a, b) => a - b);

  if (isCard) {
    const cW = STANDARD_CARD_DIMENSIONS_MM.widthMm;
    const cH = STANDARD_CARD_DIMENSIONS_MM.heightMm;
    for (const y of ys) {
      for (const x of xs) {
        const cx = roundUp2(x);
        const cy = roundUp2(y);
        if (
          cx + cW <= paperW + 1e-4 &&
          cy + cH <= paperH + 1e-4 &&
          !overlapsAny(boxes, cx, cy, cW, cH)
        ) {
          return {
            fits: true,
            xMm: cx,
            yMm: cy,
            widthMm: cW,
            heightMm: cH,
            rotationDegrees: 0,
          };
        }
        if (
          cx + cH <= paperW + 1e-4 &&
          cy + cW <= paperH + 1e-4 &&
          !overlapsAny(boxes, cx, cy, cH, cW)
        ) {
          return {
            fits: true,
            xMm: cx,
            yMm: cy,
            widthMm: cW,
            heightMm: cH,
            rotationDegrees: 90,
          };
        }
      }
    }
    return { fits: false };
  }

  let best: { x: number; y: number; w: number; h: number; area: number } | null = null;
  for (let yi = 0; yi < ys.length; yi++) {
    for (let xi = 0; xi < xs.length; xi++) {
      for (let yj = yi + 1; yj < ys.length; yj++) {
        for (let xj = xi + 1; xj < xs.length; xj++) {
          const x = xs[xi]!;
          const y = ys[yi]!;
          const w = xs[xj]! - x;
          const h = ys[yj]! - y;
          if (w < MIN_FREE_RECT_MM || h < MIN_FREE_RECT_MM || overlapsAny(boxes, x, y, w, h)) {
            continue;
          }
          const area = w * h;
          if (
            !best ||
            area > best.area + 1e-3 ||
            (Math.abs(area - best.area) <= 1e-3 && (y < best.y || (y === best.y && x < best.x)))
          ) {
            best = { x, y, w, h, area };
          }
        }
      }
    }
  }
  if (!best) return { fits: false };
  const xMm = roundUp2(best.x);
  const yMm = roundUp2(best.y);
  const availW = Math.max(0.01, best.x + best.w - xMm);
  const availH = Math.max(0.01, best.y + best.h - yMm);
  const ratio = aspectRatio > 0 ? aspectRatio : paperW / paperH;
  let fitW = availW;
  let fitH = fitW / ratio;
  if (fitH > availH) {
    fitH = availH;
    fitW = fitH * ratio;
  }
  const wMm = roundDown2(fitW);
  const hMm = roundDown2(fitH);
  if (wMm < MIN_PLACED_DIM_MM || hMm < MIN_PLACED_DIM_MM) return { fits: false };
  return {
    fits: true,
    xMm,
    yMm,
    widthMm: wMm,
    heightMm: hMm,
    rotationDegrees: 0,
  };
}

export interface EmptySheetRegionMm {
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
}

export function findLargestEmptyRegionOnFace(
  existingOnFace: readonly Placement[],
  paperW: number,
  paperH: number,
  margins: PrintableMarginsMm = ZERO_PRINTABLE_MARGINS_MM
): EmptySheetRegionMm | null {
  const minX = Math.max(0, margins.leftMm);
  const minY = Math.max(0, margins.topMm);
  const maxX = Math.max(minX, paperW - Math.max(0, margins.rightMm));
  const maxY = Math.max(minY, paperH - Math.max(0, margins.bottomMm));
  if (maxX - minX < MIN_ADD_REGION_W_MM || maxY - minY < MIN_ADD_REGION_H_MM) return null;

  const boxes = existingOnFace.map((p) => {
    const dim = getEffectivePlacementDimensions(p);
    return { xMm: p.xMm, yMm: p.yMm, widthMm: dim.widthMm, heightMm: dim.heightMm };
  });
  const xs = Array.from(
    new Set([
      minX,
      ...boxes.flatMap((b) => [b.xMm, b.xMm + b.widthMm]).filter((x) => x > minX && x < maxX),
      maxX,
    ])
  ).sort((a, b) => a - b);
  const ys = Array.from(
    new Set([
      minY,
      ...boxes.flatMap((b) => [b.yMm, b.yMm + b.heightMm]).filter((y) => y > minY && y < maxY),
      maxY,
    ])
  ).sort((a, b) => a - b);

  let best: (EmptySheetRegionMm & { area: number }) | null = null;
  for (let yi = 0; yi < ys.length; yi++) {
    for (let xi = 0; xi < xs.length; xi++) {
      for (let yj = yi + 1; yj < ys.length; yj++) {
        for (let xj = xi + 1; xj < xs.length; xj++) {
          const xMm = xs[xi]!;
          const yMm = ys[yi]!;
          const widthMm = xs[xj]! - xMm;
          const heightMm = ys[yj]! - yMm;
          if (
            widthMm < MIN_ADD_REGION_W_MM ||
            heightMm < MIN_ADD_REGION_H_MM ||
            overlapsAny(boxes, xMm, yMm, widthMm, heightMm)
          ) {
            continue;
          }
          const area = widthMm * heightMm;
          if (
            !best ||
            area > best.area + 1e-3 ||
            (Math.abs(area - best.area) <= 1e-3 &&
              (yMm < best.yMm || (yMm === best.yMm && xMm < best.xMm)))
          ) {
            best = { xMm, yMm, widthMm, heightMm, area };
          }
        }
      }
    }
  }
  if (!best) return null;
  return {
    xMm: Number(best.xMm.toFixed(2)),
    yMm: Number(best.yMm.toFixed(2)),
    widthMm: Number(best.widthMm.toFixed(2)),
    heightMm: Number(best.heightMm.toFixed(2)),
  };
}
