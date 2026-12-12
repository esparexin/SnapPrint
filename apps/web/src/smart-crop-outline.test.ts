import { describe, expect, it } from 'vitest';
import { findDocumentCrop } from '../app/s/[slug]/smart-crop-detection';

type Point = readonly [number, number];
type Layer = { outline: Point[]; tone: number };

const width = 240;
const height = 300;
const box = (left: number, top: number, right: number, bottom: number): Point[] => [
  [left, top],
  [right, top],
  [right, bottom],
  [left, bottom],
];

function scene(layers: Layer[], lighting = 0) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let value = 66;
      for (const { outline, tone } of layers) {
        const inside = outline.every(([ax, ay], i) => {
          const [bx, by] = outline[(i + 1) % outline.length]!;
          return (bx - ax) * (y - ay) >= (by - ay) * (x - ax);
        });
        if (inside) value = tone;
      }
      const offset = (y * width + x) * 4;
      const texture = ((x * 7 + y * 13) % 11) - 5;
      data.fill(value + lighting * (x / width - y / height) + texture, offset, offset + 3);
      data[offset + 3] = 255;
    }
  }
  return { data, width, height };
}

function expectDocument(layers: Layer[], illumination = 0, extra = 20) {
  const crop = findDocumentCrop(scene(layers, illumination));
  expect(crop).not.toBeNull();
  if (!crop) return;
  const bounds = [
    crop.xRatio * width,
    crop.yRatio * height,
    (crop.xRatio + crop.widthRatio) * width,
    (crop.yRatio + crop.heightRatio) * height,
  ];
  const outline = layers[0]!.outline;
  const left = Math.max(0, Math.min(...outline.map(([x]) => x)));
  const top = Math.max(0, Math.min(...outline.map(([, y]) => y)));
  const right = Math.min(width, Math.max(...outline.map(([x]) => x)));
  const bottom = Math.min(height, Math.max(...outline.map(([, y]) => y)));
  expect(bounds[0]).toBeLessThanOrEqual(left + 1e-6);
  expect(bounds[1]).toBeLessThanOrEqual(top + 1e-6);
  expect(bounds[2]).toBeGreaterThanOrEqual(right - 1e-6);
  expect(bounds[3]).toBeGreaterThanOrEqual(bottom - 1e-6);
  expect(left - bounds[0]!).toBeLessThan(extra);
  expect(top - bounds[1]!).toBeLessThan(extra);
  expect(bounds[2]! - right).toBeLessThan(extra);
  expect(bounds[3]! - bottom).toBeLessThan(extra);
}

describe('oriented document boundaries', () => {
  it.each([
    {
      name: 'tilted receipt',
      outline: [
        [73, 18],
        [145, 33],
        [106, 272],
        [39, 257],
      ] as Point[],
    },
    {
      name: 'tilted business card',
      outline: [
        [53, 59],
        [208, 97],
        [183, 187],
        [29, 145],
      ] as Point[],
    },
    {
      name: 'skewed page',
      outline: [
        [48, 30],
        [186, 52],
        [205, 255],
        [30, 271],
      ] as Point[],
    },
    { name: 'long, narrow invoice', outline: box(100, 12, 133, 286) },
  ])('keeps all corners on a $name', ({ outline }) => {
    expectDocument([{ outline, tone: 201 }]);
  });

  it('separates low-contrast paper from a changing background', () => {
    expectDocument([{ outline: box(45, 45, 195, 248), tone: 91 }], 90);
  });

  it('keeps the certificate around an inner frame, text and dark code or stamp blocks', () => {
    expectDocument([
      { outline: box(25, 44, 215, 256), tone: 178 },
      { outline: box(40, 57, 200, 240), tone: 23 },
      { outline: box(44, 61, 196, 236), tone: 224 },
      { outline: box(56, 199, 81, 225), tone: 10 },
      { outline: box(98, 90, 176, 101), tone: 30 },
      { outline: box(144, 182, 181, 199), tone: 34 },
    ]);
  });

  it('keeps both image edges when a long receipt extends beyond the frame', () => {
    expectDocument([
      {
        outline: [
          [52, -15],
          [142, -15],
          [153, 318],
          [48, 318],
        ],
        tone: 220,
      },
    ]);
  });

  it('retains the original outline when a small part of one edge is obscured', () => {
    expectDocument([
      { outline: box(35, 44, 207, 259), tone: 210 },
      { outline: box(89, 34, 124, 76), tone: 66 },
    ]);
  });

  it('abstains on featureless backgrounds and scenes with two similar documents', () => {
    expect(findDocumentCrop(scene([], 110))).toBeNull();
    expect(
      findDocumentCrop(
        scene([
          { outline: box(12, 49, 108, 189), tone: 220 },
          { outline: box(129, 69, 218, 209), tone: 220 },
        ])
      )
    ).toBeNull();
  });
});
