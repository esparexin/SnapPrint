import {
  decodePDFRawStream,
  PDFDict,
  PDFDocument,
  PDFName,
  PDFNumber,
  PDFRawStream,
} from 'pdf-lib';
import sharp from 'sharp';
import { expect, it } from 'vitest';
import type { SmartPaperLayout } from '@snapprint/contracts';
import { composeSmartPaperPdf } from './smart-paper-composer.js';

it.each([
  { orientation: 2, uprightWidth: 40, uprightHeight: 24 },
  { orientation: 6, uprightWidth: 24, uprightHeight: 40 },
])(
  'composes the confirmed normalized crop for EXIF orientation $orientation',
  async ({ orientation, uprightWidth, uprightHeight }) => {
    const width = 40;
    const height = 24;
    const pixels = Buffer.alloc(width * height * 3);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const offset = (y * width + x) * 3;
        const upperLeft = x < width / 2 && y < height / 2;
        pixels[offset] = upperLeft ? 240 : 10;
        pixels[offset + 2] = upperLeft ? 10 : 240;
      }
    }
    const jpeg = await sharp(pixels, { raw: { width, height, channels: 3 } })
      .jpeg({ quality: 100, chromaSubsampling: '4:4:4' })
      .withMetadata({ orientation })
      .toBuffer();
    const assetId = 'asset_smart_crop_composition';
    const layout: SmartPaperLayout = {
      version: 1,
      paperSize: 'A4',
      paperWidthMm: 210,
      paperHeightMm: 297,
      colorMode: 'color',
      sides: 'single_sided',
      copies: 1,
      sources: [{ assetId, copies: 1, pageSelection: 'all' }],
      placements: [
        {
          assetId,
          pageNumber: 1,
          sourceCopyNumber: 1,
          sheetNumber: 1,
          side: 'front',
          xMm: 15,
          yMm: 12,
          widthMm: 48,
          heightMm: 80,
          rotationDegrees: 90,
          // EXIF 2 and 6 both move the raw top-left quadrant to the upright top-right.
          crop: { xRatio: 0.5, yRatio: 0, widthRatio: 0.5, heightRatio: 0.5 },
        },
      ],
    };
    const composed = await composeSmartPaperPdf(
      layout,
      new Map([[assetId, { mimeType: 'image/jpeg', data: jpeg }]])
    );
    const pdf = await PDFDocument.load(composed);
    expect(pdf.getPageCount()).toBe(1);
    const images = pdf.getPage(0).node.Resources()!.lookup(PDFName.of('XObject'), PDFDict);
    const embedded = images.lookup(images.keys()[0]!);
    if (!(embedded instanceof PDFRawStream)) throw new Error('Expected a cropped image stream');
    expect(embedded.dict.lookup(PDFName.of('Width'), PDFNumber).asNumber()).toBe(uprightWidth / 2);
    expect(embedded.dict.lookup(PDFName.of('Height'), PDFNumber).asNumber()).toBe(
      uprightHeight / 2
    );
    const rgb = decodePDFRawStream(embedded).decode();
    expect(rgb).toHaveLength((width / 2) * (height / 2) * 3);
    // Inspect the interior to avoid JPEG ringing at the original colour boundary.
    const center = ((uprightHeight / 4) * (uprightWidth / 2) + uprightWidth / 4) * 3;
    expect(rgb[center]).toBeGreaterThan(220);
    expect(rgb[center + 2]).toBeLessThan(30);
  }
);
