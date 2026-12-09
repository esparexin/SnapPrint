import { STANDARD_CARD_DIMENSIONS_MM, SmartPaperLayout } from '@snapprint/contracts';
import { getEffectivePlacementDimensions } from './smart-paper-card-framing.js';

type Placement = SmartPaperLayout['placements'][number];
const MIN_FREE_RECT_MM = 25;
const MIN_PLACED_DIM_MM = 20;

function roundDown2(n: number): number {
  return Math.max(0.01, Math.floor(n * 100) / 100);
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
        if (
          x + cW <= paperW + 1e-4 &&
          y + cH <= paperH + 1e-4 &&
          !overlapsAny(boxes, x, y, cW, cH)
        ) {
          return {
            fits: true,
            xMm: Number(x.toFixed(2)),
            yMm: Number(y.toFixed(2)),
            widthMm: cW,
            heightMm: cH,
            rotationDegrees: 0,
          };
        }
        if (
          x + cH <= paperW + 1e-4 &&
          y + cW <= paperH + 1e-4 &&
          !overlapsAny(boxes, x, y, cH, cW)
        ) {
          return {
            fits: true,
            xMm: Number(x.toFixed(2)),
            yMm: Number(y.toFixed(2)),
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
  const ratio = aspectRatio > 0 ? aspectRatio : paperW / paperH;
  let fitW = best.w;
  let fitH = fitW / ratio;
  if (fitH > best.h) {
    fitH = best.h;
    fitW = fitH * ratio;
  }
  const wMm = roundDown2(fitW);
  const hMm = roundDown2(fitH);
  if (wMm < MIN_PLACED_DIM_MM || hMm < MIN_PLACED_DIM_MM) return { fits: false };
  return {
    fits: true,
    xMm: Number(best.x.toFixed(2)),
    yMm: Number(best.y.toFixed(2)),
    widthMm: wMm,
    heightMm: hMm,
    rotationDegrees: 0,
  };
}
