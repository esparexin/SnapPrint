import type { SmartPaperLayout, SmartPaperPlacement } from '@snapprint/contracts';
import type { PDFDocument, PDFImage } from 'pdf-lib';
import sharp from 'sharp';

export async function normalizeSmartPaperImage(
  data: Uint8Array,
  colorMode: SmartPaperLayout['colorMode'],
  crop?: SmartPaperPlacement['crop']
): Promise<Buffer> {
  const image = sharp(data).autoOrient();
  if (colorMode === 'black_and_white') image.grayscale();
  if (crop) {
    const {
      autoOrient: { width: imageWidth, height: imageHeight },
    } = await image.metadata();
    const left = Math.max(0, Math.min(imageWidth - 1, Math.round(crop.xRatio * imageWidth)));
    const top = Math.max(0, Math.min(imageHeight - 1, Math.round(crop.yRatio * imageHeight)));
    const width = Math.max(
      1,
      Math.min(imageWidth - left, Math.round(crop.widthRatio * imageWidth))
    );
    const height = Math.max(
      1,
      Math.min(imageHeight - top, Math.round(crop.heightRatio * imageHeight))
    );
    image.extract({ left, top, width, height });
  }

  // pdf-lib decodes this intermediate PNG and compresses the embedded pixels itself.
  return image.png({ compressionLevel: 1 }).toBuffer();
}

export async function embedSmartPaperImage(
  output: PDFDocument,
  source: { data: Uint8Array; mimeType: string },
  colorMode: SmartPaperLayout['colorMode'],
  crop?: SmartPaperPlacement['crop']
): Promise<PDFImage> {
  if (source.mimeType === 'image/jpeg' && colorMode === 'color' && !crop) {
    // Use the same oriented JPEG the old path decoded into a PNG.
    const oriented = await sharp(source.data).autoOrient().jpeg().toBuffer();
    return output.embedJpg(oriented);
  }
  return output.embedPng(await normalizeSmartPaperImage(source.data, colorMode, crop));
}
