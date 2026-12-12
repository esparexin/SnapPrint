import type { Point, Region } from './smart-crop-regions';

export type Bounds = { left: number; top: number; right: number; bottom: number };
const EDGE_SEARCH_RADIUS = 5;
const FIT_SEARCH_RADIUS = 14;
const EDGE_SAMPLES = 28;

const cross = (a: Point, b: Point, c: Point) =>
  (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);

function convexHull(points: Point[]): Point[] {
  const sorted = points.sort((a, b) => a.x - b.x || a.y - b.y);
  function half(ordered: Point[]) {
    const hull: Point[] = [];
    for (const p of ordered) {
      while (hull.length > 1 && cross(hull[hull.length - 2]!, hull[hull.length - 1]!, p) <= 0) {
        hull.pop();
      }
      hull.push(p);
    }
    return hull.slice(0, -1);
  }
  return [...half(sorted), ...half(sorted.reverse())];
}

function polygonArea(points: Point[]): number {
  return (
    points.reduce((sum, p, i) => {
      const next = points[(i + 1) % points.length]!;
      return sum + p.x * next.y - p.y * next.x;
    }, 0) / 2
  );
}

function quadrilateral(hull: Point[]): Point[] {
  const corners = hull.slice();
  // The least-area removals absorb ragged edges while preserving the dominant four corners.
  while (corners.length > 4) {
    let least = Infinity;
    let index = 0;
    for (let i = 0; i < corners.length; i++) {
      const loss = cross(
        corners[(i + corners.length - 1) % corners.length]!,
        corners[i]!,
        corners[(i + 1) % corners.length]!
      );
      if (loss < least) {
        least = loss;
        index = i;
      }
    }
    corners.splice(index, 1);
  }
  return corners;
}

function isPlausible(corners: Point[]) {
  return corners.every((a, i) => {
    const b = corners[(i + 1) % 4]!;
    const c = corners[(i + 2) % 4]!;
    const side = Math.hypot(b.x - a.x, b.y - a.y);
    const next = Math.hypot(c.x - b.x, c.y - b.y);
    // Permit perspective skew, but reject spikes and nearly flat corners.
    return side >= 12 && cross(a, b, c) / (side * next) > 0.52;
  });
}

type EdgeMatch = { offset: number; strength: number };
type Side = { a: Point; b: Point; nx: number; ny: number };
type Fit = { start: number; end: number; coverage: number; separation: number };

function edgeMatch(
  read: (x: number, y: number) => number,
  x: number,
  y: number,
  { nx, ny }: Side
): EdgeMatch[] {
  const matches: EdgeMatch[] = [];
  for (let offset = -FIT_SEARCH_RADIUS; offset <= FIT_SEARCH_RADIUS; offset++) {
    const at = (d: number) => read(x + nx * (offset + d), y + ny * (offset + d));
    const inside = at(2);
    const outside = at(-2);
    const farInside = at(5);
    const farOutside = at(-5);
    const change = inside - outside;
    const separation = (inside + farInside - outside - farOutside) / 2;
    const texture = (Math.abs(inside - farInside) + Math.abs(outside - farOutside)) / 2;
    // Reject texture and thin lines whose contrast reverses beyond the edge.
    const strength = Math.sign(change) * Math.min(Math.abs(change), Math.abs(separation));
    if (
      change * separation > 0 &&
      Math.abs(change) >= 7 + texture * 0.3 &&
      Math.abs(strength) >= 9
    ) {
      matches.push({ offset, strength });
    }
  }
  return matches;
}

function fitSide(read: (x: number, y: number) => number, side: Side, polarity: number): Fit {
  const { a, b } = side;
  const samples = Array.from({ length: EDGE_SAMPLES }, (_, i) => {
    const along = 0.06 + (0.88 * (i + 0.5)) / EDGE_SAMPLES;
    return {
      along,
      edges: edgeMatch(read, a.x + (b.x - a.x) * along, a.y + (b.y - a.y) * along, side),
    };
  });

  let best = { start: 0, end: 0, coverage: 0, separation: 0 };
  let bestScore = 0;
  // Compare a bounded set of oriented lines, with a small preference for the original contour.
  const offsets = [0, -5, 5, -10, 10, -14, 14];
  const maxSlope = lengthOf(side) * 0.18;
  for (const start of offsets) {
    for (const end of offsets) {
      if (Math.abs(start - end) > maxSlope) continue;
      let hits = 0;
      let contrast = 0;
      for (const { along, edges } of samples) {
        const expected = start + (end - start) * along;
        let strongest = 0;
        for (const { offset, strength } of edges) {
          if (
            Math.abs(offset - expected) <= EDGE_SEARCH_RADIUS &&
            strength * polarity > strongest
          ) {
            strongest = strength * polarity;
          }
        }
        if (strongest > 0) {
          hits++;
          contrast += Math.min(45, strongest);
        }
      }
      const coverage = hits / EDGE_SAMPLES;
      const separation = contrast / (EDGE_SAMPLES * 45);
      const score = coverage + 0.2 * separation - (Math.abs(start) + Math.abs(end)) * 0.003;
      if (score <= bestScore) continue;
      bestScore = score;
      best = { start, end, coverage, separation };
    }
  }
  return best;
}

const lengthOf = ({ a, b }: Pick<Side, 'a' | 'b'>) => Math.hypot(b.x - a.x, b.y - a.y);
const atOffset = (p: Point, { nx, ny }: Side, offset: number) => ({
  x: p.x + nx * offset,
  y: p.y + ny * offset,
});

function intersection(previous: Pick<Side, 'a' | 'b'>, next: Pick<Side, 'a' | 'b'>) {
  const dx = previous.b.x - previous.a.x;
  const dy = previous.b.y - previous.a.y;
  const nx = next.b.x - next.a.x;
  const ny = next.b.y - next.a.y;
  const determinant = dx * ny - dy * nx;
  if (Math.abs(determinant) < 1) return next.a;
  const fraction = ((next.a.x - previous.a.x) * ny - (next.a.y - previous.a.y) * nx) / determinant;
  return { x: previous.a.x + dx * fraction, y: previous.a.y + dy * fraction };
}

function frameSide(a: Point, b: Point, width: number, height: number) {
  const near = (first: number, last: number) => Math.max(first, last) <= 2;
  return (
    near(a.x, b.x) ||
    near(a.y, b.y) ||
    near(width - 1 - a.x, width - 1 - b.x) ||
    near(height - 1 - a.y, height - 1 - b.y)
  );
}

export function fitDocumentRegion(region: Region, gray: Uint8Array, width: number, height: number) {
  const hull = convexHull(region.outline);
  if (hull.length < 4) return null;
  const hullArea = polygonArea(hull);
  const fill = region.size / hullArea;
  if (!region.adaptive && fill < 0.63) return null;
  const corners = quadrilateral(hull);
  const area = polygonArea(corners);
  if (area < width * height * 0.021 || area < hullArea * 0.85 || !isPlausible(corners)) return null;

  const read = (x: number, y: number) => {
    x = Math.round(x);
    y = Math.round(y);
    return x < 0 || y < 0 || x >= width || y >= height ? NaN : gray[y * width + x]!;
  };
  const sides = corners.map((a, i) => {
    const b = corners[(i + 1) % 4]!;
    if (frameSide(a, b, width, height)) return { a, b, fit: null };
    const length = lengthOf({ a, b });
    const side = { a, b, nx: (a.y - b.y) / length, ny: (b.x - a.x) / length };
    const fit = fitSide(read, side, region.polarity);
    return { a: atOffset(a, side, fit.start), b: atOffset(b, side, fit.end), fit };
  });
  const evidence = sides.flatMap(({ fit }) => (fit ? [fit] : []));
  if (evidence.length < 2) return null;
  const coverage = evidence.map(({ coverage }) => coverage);
  const weakest = Math.min(...coverage);
  const average = coverage.reduce((sum, side) => sum + side, 0) / evidence.length;
  const clipped = evidence.length < 4;
  // An open outline is only credible when frame edges account for the missing sides.
  if (clipped && (area < width * height * 0.12 || weakest < 0.78)) return null;
  if (evidence.length === 2 && Boolean(sides[0]!.fit) !== Boolean(sides[2]!.fit)) return null;
  if (weakest < 0.5 || average < 0.72) return null;
  const separation = evidence.reduce((sum, side) => sum + side.separation, 0) / evidence.length;
  const bounds: Bounds = { left: width, right: 0, top: height, bottom: 0 };
  const fittedCorners = sides.map((side, i) => intersection(sides[(i + 3) % 4]!, side));
  if (fittedCorners.some((p, i) => Math.hypot(p.x - corners[i]!.x, p.y - corners[i]!.y) > 32))
    return null;
  for (const { x, y } of [...hull, ...fittedCorners]) {
    bounds.left = Math.min(bounds.left, x);
    bounds.right = Math.max(bounds.right, x + 1);
    bounds.top = Math.min(bounds.top, y);
    bounds.bottom = Math.max(bounds.bottom, y + 1);
  }
  if (bounds.right - bounds.left < width * 0.1 || bounds.bottom - bounds.top < height * 0.1)
    return null;
  const score = 0.5 * weakest + 0.35 * average + 0.15 * separation;
  return score >= 0.64 ? { bounds, score } : null;
}
