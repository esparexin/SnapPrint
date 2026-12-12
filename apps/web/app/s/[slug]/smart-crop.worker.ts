import type { SmartPaperCrop } from '@snapprint/contracts';
import { findDocumentCrop } from './smart-crop-detection';

export interface SmartCropSource {
  previewUrl: string;
  width: number;
  height: number;
}

export type SmartCropResult =
  | { kind: 'suggestion'; crop: SmartPaperCrop }
  | { kind: 'no-boundary' | 'unavailable' };

const ANALYSIS_MAX_EDGE = 768;
const MAX_IMAGE_PIXELS = 32_000_000;

async function detect(source: SmartCropSource): Promise<SmartCropResult> {
  const { width, height, previewUrl } = source;
  if (
    typeof OffscreenCanvas === 'undefined' ||
    typeof createImageBitmap !== 'function' ||
    width * height > MAX_IMAGE_PIXELS
  ) {
    return { kind: 'unavailable' };
  }
  const scale = Math.min(1, ANALYSIS_MAX_EDGE / Math.max(width, height));
  const resizeWidth = Math.max(1, Math.round(width * scale));
  const resizeHeight = Math.max(1, Math.round(height * scale));
  const canvas = new OffscreenCanvas(resizeWidth, resizeHeight);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return { kind: 'unavailable' };

  const response = await fetch(previewUrl);
  if (!response.ok) return { kind: 'unavailable' };
  const image = await createImageBitmap(await response.blob(), {
    imageOrientation: 'from-image',
    resizeWidth,
    resizeHeight,
    resizeQuality: 'medium',
  });
  try {
    // Engines that skip resize may still return the full, upright preview dimensions.
    const resized = image.width === resizeWidth && image.height === resizeHeight;
    const upright = image.width === width && image.height === height;
    if (!resized && !upright) {
      return { kind: 'unavailable' };
    }
    context.drawImage(image, 0, 0, resizeWidth, resizeHeight);
  } finally {
    image.close();
  }
  const crop = findDocumentCrop(context.getImageData(0, 0, resizeWidth, resizeHeight));
  return crop ? { kind: 'suggestion', crop } : { kind: 'no-boundary' };
}

const worker = self as unknown as Pick<Worker, 'onmessage' | 'postMessage'>;
worker.onmessage = async ({ data }: MessageEvent<SmartCropSource>) => {
  try {
    worker.postMessage(await detect(data));
  } catch {
    worker.postMessage({ kind: 'unavailable' } satisfies SmartCropResult);
  }
};
