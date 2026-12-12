type Raster = { width: number; height: number; data: Uint8ClampedArray };
export type Point = { x: number; y: number };
export type Region = { outline: Point[]; size: number; adaptive: boolean; polarity: 1 | -1 };

const MIN_AREA_RATIO = 0.018;

export function imageLuminance({ width, height, data }: Raster): Uint8Array {
  const gray = new Uint8Array(width * height);
  for (let i = 0; i < gray.length; i++) {
    const px = i * 4;
    const alpha = data[px + 3]! / 255;
    const luminance = (77 * data[px]! + 150 * data[px + 1]! + 29 * data[px + 2]!) / 256;
    gray[i] = luminance * alpha + 255 * (1 - alpha);
  }
  return gray;
}

function summedArea(gray: Uint8Array, width: number, height: number) {
  const stride = width + 1;
  const sum = new Uint32Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      const i = (y + 1) * stride + x + 1;
      row += gray[y * width + x]!;
      sum[i] = row + sum[i - stride]!;
    }
  }
  return (x: number, y: number, radius: number) => {
    const left = Math.max(0, x - radius);
    const top = Math.max(0, y - radius);
    const right = Math.min(width, x + radius + 1);
    const bottom = Math.min(height, y + radius + 1);
    return (
      (sum[bottom * stride + right]! -
        sum[bottom * stride + left]! -
        sum[top * stride + right]! +
        sum[top * stride + left]!) /
      ((right - left) * (bottom - top))
    );
  };
}

function toneCuts(gray: Uint8Array) {
  const histogram = new Uint32Array(256);
  for (const level of gray) histogram[level]!++;
  let count = 0;
  let low = 0;
  let high = 255;
  for (let value = 0; value < histogram.length; value++) {
    count += histogram[value]!;
    if (count < gray.length * 0.008) low = value;
    if (count >= gray.length * 0.992) {
      high = value;
      break;
    }
  }
  return [...new Set([0.18, 0.34, 0.5, 0.66, 0.82].map((f) => Math.round(low + f * (high - low))))];
}

function rowExtrema(queue: Int32Array, size: number, width: number, height: number): Point[] {
  const left = new Int16Array(height).fill(width);
  const right = new Int16Array(height).fill(-1);
  for (let i = 0; i < size; i++) {
    const cell = queue[i]!;
    const x = cell % width;
    const y = (cell - x) / width;
    left[y] = Math.min(left[y]!, x);
    right[y] = Math.max(right[y]!, x);
  }
  const points: Point[] = [];
  for (let y = 0; y < height; y++) {
    if (right[y]! < 0) continue;
    points.push({ x: left[y]!, y }, { x: right[y]!, y });
  }
  return points;
}

function* scanMask(
  mask: Uint8Array,
  queue: Int32Array,
  width: number,
  height: number,
  adaptive: boolean
): IterableIterator<Region> {
  const minSize = Math.max(60, Math.floor(mask.length * MIN_AREA_RATIO * (adaptive ? 0.3 : 1)));
  let tail = 0;
  function enqueue(i: number, label: number) {
    if (mask[i] !== label) return;
    mask[i] = 0;
    queue[tail++] = i;
  }

  for (let seed = 0; seed < mask.length; seed++) {
    const label = mask[seed]!;
    if (label === 0) continue;
    tail = 0;
    enqueue(seed, label);
    for (let head = 0; head < tail; head++) {
      const cell = queue[head]!;
      const x = cell % width;
      if (x > 0) enqueue(cell - 1, label);
      if (x < width - 1) enqueue(cell + 1, label);
      if (cell >= width) enqueue(cell - width, label);
      if (cell < mask.length - width) enqueue(cell + width, label);
    }
    if (tail >= minSize && tail < mask.length * 0.98) {
      yield {
        outline: rowExtrema(queue, tail, width, height),
        size: tail,
        adaptive,
        polarity: label === 1 ? 1 : -1,
      };
    }
  }
}

export function* documentRegions(gray: Uint8Array, width: number, height: number) {
  const average = summedArea(gray, width, height);
  const smooth = new Uint8Array(gray.length);
  const local = new Int8Array(gray.length);
  const mask = new Uint8Array(gray.length);
  const queue = new Int32Array(gray.length);
  const localRadius = Math.max(10, Math.round(Math.min(width, height) * 0.085));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const tone = average(x, y, 2);
      smooth[i] = tone;
      local[i] = (tone - average(x, y, localRadius)) / 2;
    }
  }
  for (const cutoff of toneCuts(smooth)) {
    for (let i = 0; i < mask.length; i++) mask[i] = smooth[i]! > cutoff ? 1 : 2;
    yield* scanMask(mask, queue, width, height, false);
  }
  // The local mask can follow a continuous rim even when shadows split the paper tone.
  for (let i = 0; i < mask.length; i++) {
    const value = local[i]!;
    mask[i] = value >= 4 ? 1 : value <= -4 ? 2 : 0;
  }
  yield* scanMask(mask, queue, width, height, true);
}
