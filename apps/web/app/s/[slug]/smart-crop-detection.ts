import type { SmartPaperCrop } from '@snapprint/contracts';
import { clampVisualCrop } from './smart-paper-subeditor-gestures';

type Raster = { width: number; height: number; data: Uint8ClampedArray };
type Edge = { position: number; sign: number; votes: number };
type Rectangle = { left: number; top: number; right: number; bottom: number; score: number };

const EDGE_CONTRAST = 32;
const EDGE_SAMPLES = 32;
const EDGE_RADIUS = 2;

function imageLuminance({ width, height, data }: Raster): Uint8Array {
  const gray = new Uint8Array(width * height);
  for (let i = 0; i < gray.length; i++) {
    const px = i * 4;
    const alpha = data[px + 3]! / 255;
    const luminance = (77 * data[px]! + 150 * data[px + 1]! + 29 * data[px + 2]!) / 256;
    gray[i] = luminance * alpha + 255 * (1 - alpha);
  }
  return gray;
}

function scanAxis(
  gray: Uint8Array,
  scanLength: number,
  lineLength: number,
  scanStride: number,
  lineStride: number
) {
  const edgeAt = (position: number, along: number) => {
    const index = position * scanStride + along * lineStride;
    return gray[index + scanStride]! - gray[index - 2 * scanStride]!;
  };
  const candidates: Edge[] = [];
  for (let position = 2; position < scanLength - 1; position++) {
    let lighter = 0;
    let darker = 0;
    for (let along = 0; along < lineLength; along++) {
      const edge = edgeAt(position, along);
      if (edge >= EDGE_CONTRAST) lighter++;
      else if (edge <= -EDGE_CONTRAST) darker++;
    }
    const votes = Math.max(lighter, darker);
    if (votes >= lineLength * 0.16) {
      candidates.push({ position, votes, sign: lighter >= darker ? 1 : -1 });
    }
  }

  const peaks: Edge[] = [];
  for (const edge of candidates.sort((a, b) => b.votes - a.votes)) {
    if (peaks.length === 12) break;
    if (peaks.every((peak) => Math.abs(peak.position - edge.position) > 4)) peaks.push(edge);
  }
  const pairs = peaks.flatMap((first) =>
    peaks
      .filter(
        (last) => last.sign === -first.sign && last.position - first.position >= scanLength * 0.25
      )
      .map((last) => ({ first, last }))
  );
  const coverage = (edge: Edge, start: number, end: number) => {
    let hits = 0;
    for (let i = 0; i < EDGE_SAMPLES; i++) {
      const along = Math.floor(start + ((end - start) * (i + 0.5)) / EDGE_SAMPLES);
      for (
        let pos = Math.max(edge.position - EDGE_RADIUS, 2);
        pos <= Math.min(edge.position + EDGE_RADIUS, scanLength - 2);
        pos++
      ) {
        if (edgeAt(pos, along) * edge.sign < EDGE_CONTRAST) continue;
        hits++;
        break;
      }
    }
    return hits / EDGE_SAMPLES;
  };
  return { pairs, coverage };
}

function intersectionOverUnion(a: Rectangle, b: Rectangle): number {
  const overlapWidth = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
  const overlapHeight = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  const overlap = overlapWidth * overlapHeight;
  const area = (b.right - b.left) * (b.bottom - b.top) + (a.right - a.left) * (a.bottom - a.top);
  return overlap / (area - overlap);
}

/** Bounds are measured on an upright raster with no letterboxing. */
export function findDocumentCrop(raster: Raster): SmartPaperCrop | null {
  const { width, height } = raster;
  if (width < 32 || height < 32) return null;
  const gray = imageLuminance(raster);
  const x = scanAxis(gray, width, height, 1, width);
  const y = scanAxis(gray, height, width, width, 1);
  const rectangles: Rectangle[] = [];

  for (const { first: left, last: right } of x.pairs) {
    for (const { first: top, last: bottom } of y.pairs) {
      if (left.sign !== top.sign) continue;
      const spanX = right.position - left.position;
      const spanY = bottom.position - top.position;
      if (spanX * spanY < width * height * 0.12) continue;
      const sides = [
        x.coverage(left, top.position, bottom.position),
        x.coverage(right, top.position, bottom.position),
        y.coverage(top, left.position, right.position),
        y.coverage(bottom, left.position, right.position),
      ];
      const weakest = Math.min(...sides);
      if (weakest < 0.78) continue;
      rectangles.push({
        left: left.position,
        top: top.position,
        right: right.position,
        bottom: bottom.position,
        score: (weakest + sides.reduce((sum, side) => sum + side, 0) / 4) / 2,
      });
    }
  }

  rectangles.sort((a, b) => b.score - a.score);
  const best = rectangles[0];
  if (!best || best.score < 0.86) return null;
  if (
    rectangles.some(
      (candidate) =>
        best.score - candidate.score <= 0.08 && intersectionOverUnion(candidate, best) < 0.8
    )
  ) {
    return null;
  }

  // Leave a little room for the downscaled edge and crop rounding.
  const left = Math.max(0, best.left - EDGE_RADIUS);
  const top = Math.max(0, best.top - EDGE_RADIUS);
  return clampVisualCrop({
    xRatio: left / width,
    yRatio: top / height,
    widthRatio: (Math.min(width, best.right + EDGE_RADIUS) - left) / width,
    heightRatio: (Math.min(height, best.bottom + EDGE_RADIUS) - top) / height,
  });
}
