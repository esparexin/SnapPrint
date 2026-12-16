import { PDFDocument, PDFPage } from 'pdf-lib';
import sharp from 'sharp';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SmartPaperLayout, SmartPaperPlacement } from '@snapprint/contracts';
import { composeSmartPaperPdf } from './smart-paper-composer.js';

const placement: SmartPaperPlacement = {
  assetId: 'image_reuse_fixture',
  pageNumber: 1,
  sourceCopyNumber: 1,
  sheetNumber: 1,
  side: 'front',
  xMm: 10,
  yMm: 20,
  widthMm: 80,
  heightMm: 40,
  rotationDegrees: 0,
};
function layout(
  placements: SmartPaperPlacement[],
  colorMode: SmartPaperLayout['colorMode'] = 'color'
): SmartPaperLayout {
  return {
    version: 1,
    paperSize: 'A4',
    paperWidthMm: 210,
    paperHeightMm: 297,
    colorMode,
    sides: 'double_sided',
    copies: 1,
    sources: [{ assetId: placement.assetId, pageSelection: '1', copies: placements.length }],
    placements,
  };
}
async function fixture() {
  const pixels = Buffer.from(Array.from({ length: 80 * 40 * 4 }, (_, i) => (i * 37) % 256));
  return sharp(pixels, { raw: { width: 80, height: 40, channels: 4 } })
    .png()
    .toBuffer();
}
const sources = (data: Uint8Array) =>
  new Map([[placement.assetId, { mimeType: 'image/png', data }]]);
afterEach(() => vi.restoreAllMocks());

describe('Smart Paper image reuse', () => {
  it('processes identical pixels once across positions, rotations, sizes and sheet faces', async () => {
    const data = await fixture();
    const encode = vi.spyOn(sharp.prototype, 'toBuffer');
    const embed = vi.spyOn(PDFDocument.prototype, 'embedPng');
    const draw = vi.spyOn(PDFPage.prototype, 'drawImage');
    const placements = [
      placement,
      { ...placement, xMm: 100, rotationDegrees: 90 as const },
      {
        ...placement,
        side: 'back' as const,
        widthMm: 40,
        heightMm: 20,
        rotationDegrees: 180 as const,
      },
      { ...placement, sheetNumber: 2, rotationDegrees: 270 as const },
    ];
    const pdf = await PDFDocument.load(
      await composeSmartPaperPdf(layout(placements), sources(data))
    );
    expect(encode).toHaveBeenCalledTimes(1); // Single-pass autoOrient and PNG normalization, once.
    expect(embed).toHaveBeenCalledTimes(1);
    expect(draw).toHaveBeenCalledTimes(4);
    expect(new Set(draw.mock.calls.map(([image]) => image)).size).toBe(1);
    expect(draw.mock.calls.map(([, options]) => options?.rotate?.angle)).toEqual([0, 270, 180, 90]);
    const mm = 72 / 25.4;
    const first = draw.mock.calls[0]![1]!;
    expect(first.x).toBeCloseTo(10 * mm);
    expect(first.y).toBeCloseTo((297 - 20 - 40) * mm);
    expect(first.width).toBeCloseTo(80 * mm);
    expect(first.height).toBeCloseTo(40 * mm);
    expect(draw.mock.calls[2]![1]!.width).toBeCloseTo(40 * mm);
    expect(draw.mock.calls[2]![1]!.height).toBeCloseTo(20 * mm);
    expect(pdf.getPageCount()).toBe(3);
    for (const page of pdf.getPages()) {
      expect(page.getWidth()).toBeCloseTo(210 * mm);
      expect(page.getHeight()).toBeCloseTo(297 * mm);
    }
    const embeddedBytes = embed.mock.calls[0]![0] as Uint8Array;
    expect(await sharp(embeddedBytes).raw().toBuffer()).toEqual(await sharp(data).raw().toBuffer());
  });

  it('keeps distinct crops and assets separate while sharing equal crop values', async () => {
    const data = await fixture();
    const crop = { xRatio: 0, yRatio: 0, widthRatio: 0.5, heightRatio: 1 };
    const embed = vi.spyOn(PDFDocument.prototype, 'embedPng');
    const input = sources(data);
    input.set('other_image', { mimeType: 'image/png', data });
    await composeSmartPaperPdf(
      layout([
        { ...placement, crop },
        { ...placement, crop: { heightRatio: 1, widthRatio: 0.5, yRatio: 0, xRatio: 0 } },
        { ...placement, crop: { ...crop, xRatio: 0.5 } },
        placement,
        { ...placement, assetId: 'other_image' },
      ]),
      input
    );
    expect(embed).toHaveBeenCalledTimes(4);
    for (const [index, left] of [0, 40].entries()) {
      const actual = embed.mock.calls[index]![0] as Uint8Array;
      expect(await sharp(actual).raw().toBuffer()).toEqual(
        await sharp(data).extract({ left, top: 0, width: 40, height: 40 }).raw().toBuffer()
      );
    }
  });

  it('preserves EXIF orientation and crop pixels for repeated JPEG placements', async () => {
    const data = await sharp(await fixture())
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();
    const oriented = await sharp(data).autoOrient().png().toBuffer();
    const expected = await sharp(oriented)
      .extract({ left: 0, top: 20, width: 20, height: 40 })
      .png()
      .toBuffer();
    const crop = { xRatio: 0, yRatio: 0.25, widthRatio: 0.5, heightRatio: 0.5 };
    const embed = vi.spyOn(PDFDocument.prototype, 'embedPng');
    await composeSmartPaperPdf(
      layout([
        { ...placement, crop },
        { ...placement, crop, rotationDegrees: 90 },
      ]),
      new Map([[placement.assetId, { mimeType: 'image/jpeg', data }]])
    );
    expect(embed).toHaveBeenCalledTimes(1);
    expect(
      await sharp(embed.mock.calls[0]![0] as Uint8Array)
        .raw()
        .toBuffer()
    ).toEqual(await sharp(expected).raw().toBuffer());
    expect(await sharp(expected).metadata()).toMatchObject({ width: 20, height: 40 });
  });

  it('isolates output documents, color modes and changed source bytes, including concurrent compositions', async () => {
    const data = await fixture();
    const alternate = await sharp(data).negate().png().toBuffer();
    const embed = vi.spyOn(PDFDocument.prototype, 'embedPng');
    await Promise.all([
      composeSmartPaperPdf(layout([placement, placement]), sources(data)),
      composeSmartPaperPdf(layout([placement, placement], 'black_and_white'), sources(data)),
      composeSmartPaperPdf(layout([placement, placement]), sources(alternate)),
    ]);
    expect(embed).toHaveBeenCalledTimes(3);
    const actual = await Promise.all(
      embed.mock.calls.map(async ([bytes]) =>
        (
          await sharp(bytes as Uint8Array)
            .raw()
            .toBuffer()
        ).toString('hex')
      )
    );
    const expected = await Promise.all([
      sharp(data).png().raw().toBuffer(),
      sharp(await sharp(data).grayscale().png().toBuffer())
        .raw()
        .toBuffer(),
      sharp(alternate).raw().toBuffer(),
    ]);
    expect(actual.sort()).toEqual(expected.map((bytes) => bytes.toString('hex')).sort());
    await expect(
      composeSmartPaperPdf(layout([placement]), sources(Buffer.from('invalid')))
    ).rejects.toThrow();
    await expect(composeSmartPaperPdf(layout([placement]), sources(data))).resolves.toBeInstanceOf(
      Uint8Array
    );
  });
});
