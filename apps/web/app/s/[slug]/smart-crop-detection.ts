import type { SmartPaperCrop } from '@snapprint/contracts';
import { fitDocumentRegion, type Bounds } from './smart-crop-outline';
import { documentRegions, imageLuminance } from './smart-crop-regions';

type Candidate = { bounds: Bounds; score: number };
const OUTPUT_PADDING = 3;
const SAME_OUTLINE_OVERLAP = 0.86;
const CONTAINMENT_TOLERANCE = 3;

function contains(outer: Bounds, inner: Bounds, slack = 0) {
  return (
    outer.left <= inner.left + slack &&
    outer.top <= inner.top + slack &&
    outer.right >= inner.right - slack &&
    outer.bottom >= inner.bottom - slack
  );
}

function overlap(a: Bounds, b: Bounds) {
  const width = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
  const height = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  const area = (rect: Bounds) => (rect.right - rect.left) * (rect.bottom - rect.top);
  return (width * height) / (area(a) + area(b) - width * height);
}

function selectDocument(candidates: Candidate[]) {
  const ranked = candidates.sort((a, b) => b.score - a.score);
  const best = ranked[0];
  if (!best) return null;
  // A supported outer boundary takes precedence over a nested frame or component.
  let outer = best.bounds;
  const near = ranked.filter(({ score }) => score >= best.score - 0.17);
  for (const { bounds, score } of ranked) {
    if (
      score >= best.score - 0.24 &&
      contains(bounds, outer) &&
      overlap(bounds, outer) < SAME_OUTLINE_OVERLAP
    )
      outer = bounds;
  }
  const document = { ...outer };
  for (const { bounds, score } of near) {
    if (overlap(outer, bounds) >= SAME_OUTLINE_OVERLAP) {
      document.left = Math.min(document.left, bounds.left);
      document.top = Math.min(document.top, bounds.top);
      document.right = Math.max(document.right, bounds.right);
      document.bottom = Math.max(document.bottom, bounds.bottom);
      continue;
    }
    if (contains(outer, bounds, CONTAINMENT_TOLERANCE)) continue;
    if (score >= best.score - 0.09) return null;
  }
  return document;
}

/** Bounds are measured on an upright raster with no letterboxing. */
export function findDocumentCrop(
  raster: Parameters<typeof imageLuminance>[0]
): SmartPaperCrop | null {
  const { width, height } = raster;
  if (width < 32 || height < 32) return null;
  const gray = imageLuminance(raster);
  const candidates: Candidate[] = [];
  for (const region of documentRegions(gray, width, height)) {
    const candidate = fitDocumentRegion(region, gray, width, height);
    if (candidate) candidates.push(candidate);
  }
  const bounds = selectDocument(candidates);
  if (!bounds) return null;
  const left = Math.max(0, bounds.left - OUTPUT_PADDING);
  const top = Math.max(0, bounds.top - OUTPUT_PADDING);
  const right = Math.min(width, bounds.right + OUTPUT_PADDING);
  const bottom = Math.min(height, bounds.bottom + OUTPUT_PADDING);
  if (left === 0 && top === 0 && right === width && bottom === height) return null;

  return {
    xRatio: left / width,
    yRatio: top / height,
    widthRatio: (right - left) / width,
    heightRatio: (bottom - top) / height,
  };
}
