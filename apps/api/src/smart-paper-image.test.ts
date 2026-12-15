import type { SmartPaperLayout } from '@snapprint/contracts';
import { PDFDocument, PDFName, PDFRawStream } from 'pdf-lib';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { composeSmartPaperPdf } from './smart-paper-composer.js';
import { embedSmartPaperImage, normalizeSmartPaperImage } from './smart-paper-image.js';

describe('Smart Paper image normalization', () => {
  it.each([2, 5, 6, 7, 8])('applies EXIF orientation %s before cropping', async (orientation) => {
    const width = 48;
    const height = 32;
    const pixels = Buffer.from(
      Array.from({ length: width * height * 3 }, (_, index) => (index * 113) % 251)
    );
    const source = await sharp(pixels, { raw: { width, height, channels: 3 } })
      .jpeg()
      .withMetadata({ orientation })
      .toBuffer();
    const oriented = await sharp(source).autoOrient().png().toBuffer();
    const metadata = await sharp(oriented).metadata();
    const expected = await sharp(oriented)
      .extract({
        left: metadata.width / 2,
        top: 0,
        width: metadata.width / 2,
        height: metadata.height / 2,
      })
      .raw()
      .toBuffer();
    const output = await normalizeSmartPaperImage(source, 'color', {
      xRatio: 0.5,
      yRatio: 0,
      widthRatio: 0.5,
      heightRatio: 0.5,
    });
    const result = await sharp(output).raw().toBuffer({ resolveWithObject: true });
    expect(result.info.width).toBe(metadata.width / 2);
    expect(result.info.height).toBe(metadata.height / 2);
    expect(result.data).toEqual(expected);
  });

  it('preserves transparency when cropping and converting to grayscale', async () => {
    const source = await sharp(Buffer.from([32, 128, 192, 25, 48, 144, 224, 210]), {
      raw: { width: 2, height: 1, channels: 4 },
    })
      .png()
      .toBuffer();
    const output = await normalizeSmartPaperImage(source, 'black_and_white', {
      xRatio: 0.5,
      yRatio: 0,
      widthRatio: 0.5,
      heightRatio: 1,
    });
    const { data, info } = await sharp(output).raw().toBuffer({ resolveWithObject: true });
    const [red, green, blue, alpha] = data;
    expect(info.width).toBe(1);
    expect([green, blue, alpha]).toEqual([red, red, 210]);
  });

  it('reuses identical crops across placements and embeds different crops separately', async () => {
    const assetId = 'test-image-asset-1';
    const placement = {
      assetId,
      pageNumber: 1,
      sourceCopyNumber: 1,
      sheetNumber: 1,
      side: 'front' as const,
      xMm: 0,
      yMm: 0,
      widthMm: 60,
      heightMm: 80,
      rotationDegrees: 0 as const,
    };
    const leftCrop = { xRatio: 0, yRatio: 0, widthRatio: 0.5, heightRatio: 1 };
    const rightCrop = { ...leftCrop, xRatio: 0.5 };
    const source = await sharp({
      create: { width: 16, height: 8, channels: 3, background: 'red' },
    })
      .png()
      .toBuffer();
    const layout: SmartPaperLayout = {
      version: 1,
      paperSize: 'A4',
      paperWidthMm: 210,
      paperHeightMm: 297,
      colorMode: 'color',
      sides: 'single_sided',
      copies: 1,
      sources: [{ assetId, pageSelection: '1', copies: 3 }],
      placements: [
        { ...placement, crop: leftCrop },
        { ...placement, crop: leftCrop, xMm: 65, rotationDegrees: 90 },
        { ...placement, crop: rightCrop, xMm: 130 },
      ],
    };
    const doc = await PDFDocument.load(
      await composeSmartPaperPdf(
        layout,
        new Map([[assetId, { mimeType: 'image/png', data: source }]])
      )
    );
    const images = doc.context
      .enumerateIndirectObjects()
      .filter(
        ([, object]) =>
          object instanceof PDFRawStream &&
          object.dict.get(PDFName.of('Subtype')) === PDFName.of('Image')
      );
    expect(images).toHaveLength(2);
  });

  it('embeds an oriented color JPEG with the same encoded pixels used by the previous path', async () => {
    const data = await sharp({
      create: { width: 48, height: 32, channels: 3, background: 'orange' },
    })
      .jpeg()
      .withMetadata({ orientation: 6 })
      .toBuffer();
    const expected = await sharp(data).rotate().toBuffer();
    const document = await PDFDocument.create();
    const image = await embedSmartPaperImage(document, { mimeType: 'image/jpeg', data }, 'color');
    expect([image.width, image.height]).toEqual([32, 48]);
    document.addPage().drawImage(image);
    await document.save();
    const stream = document.context.lookup(image.ref);
    expect(stream).toBeInstanceOf(PDFRawStream);
    if (!(stream instanceof PDFRawStream)) throw new Error('Expected an image stream');
    expect(stream.dict.get(PDFName.of('Filter'))).toEqual(PDFName.of('DCTDecode'));
    expect(Buffer.from(stream.getContents())).toEqual(expected);
  });
});
