import { afterEach, describe, expect, it, vi } from 'vitest';
import { findDocumentCrop } from '../app/s/[slug]/smart-crop-detection';
import type { SmartCropSource } from '../app/s/[slug]/smart-crop.worker';
import { createDocumentRaster } from './smart-crop-fixture';

const rectangle = { x: 30, y: 46, width: 65, height: 105 };

describe('rectangular Smart Crop detection', () => {
  it.each([
    [38, 225],
    [225, 38],
  ])('finds four opposing edges on either polarity', (background, paper) => {
    const crop = findDocumentCrop(createDocumentRaster(128, 192, [rectangle], background, paper));
    expect(crop?.xRatio).toBeCloseTo(rectangle.x / 128, 1);
    expect(crop?.yRatio).toBeCloseTo(rectangle.y / 192, 1);
    expect(crop?.widthRatio).toBeCloseTo(rectangle.width / 128, 1);
    expect(crop?.heightRatio).toBeCloseTo(rectangle.height / 192, 1);
  });

  it('declines weak, clipped, absent, and ambiguous boundaries', () => {
    expect(findDocumentCrop(createDocumentRaster(128, 192, [], 100, 100))).toBeNull();
    expect(findDocumentCrop(createDocumentRaster(128, 192, [rectangle], 100, 115))).toBeNull();
    expect(findDocumentCrop(createDocumentRaster(128, 192, [{ ...rectangle, x: 0 }]))).toBeNull();
    expect(
      findDocumentCrop(
        createDocumentRaster(192, 192, [
          { ...rectangle, x: 15 },
          { ...rectangle, x: 105 },
        ])
      )
    ).toBeNull();
  });

  it('returns the same ratios at two analysis resolutions', () => {
    const small = findDocumentCrop(createDocumentRaster(128, 192, [rectangle]));
    const large = findDocumentCrop(
      createDocumentRaster(256, 384, [{ x: 60, y: 92, width: 130, height: 210 }])
    );
    expect(small).not.toBeNull();
    expect(large).not.toBeNull();
    for (const key of ['xRatio', 'yRatio', 'widthRatio', 'heightRatio'] as const) {
      expect(large?.[key]).toBeCloseTo(small![key], 1);
    }
  });
});

describe('Smart Crop worker decoding', () => {
  afterEach(() => vi.unstubAllGlobals());

  async function startWorker() {
    const worker = {
      onmessage: null as ((event: { data: SmartCropSource }) => Promise<void>) | null,
      postMessage: vi.fn(),
    };
    vi.stubGlobal('self', worker);
    vi.resetModules();
    await import('../app/s/[slug]/smart-crop.worker');
    return worker;
  }

  const preview = { previewUrl: 'blob:original-preview', width: 2000, height: 3000 };

  it('requests EXIF normalization and maps bounds in the downscaled upright image axes', async () => {
    const resized = createDocumentRaster(512, 768, [{ x: 120, y: 184, width: 260, height: 420 }]);
    const im = { width: 512, height: 768, close: vi.fn() };
    const bitmap = vi.fn(async () => im);
    const fetchPreview = vi.fn(async () => new Response(new Blob(['original'])));
    const context = { drawImage: vi.fn(), getImageData: () => resized };
    vi.stubGlobal('createImageBitmap', bitmap);
    vi.stubGlobal('fetch', fetchPreview);
    vi.stubGlobal(
      'OffscreenCanvas',
      class {
        getContext() {
          return context;
        }
      }
    );
    const worker = await startWorker();
    await worker.onmessage!({ data: preview });

    expect(fetchPreview).toHaveBeenCalledWith(preview.previewUrl);
    expect(bitmap).toHaveBeenCalledWith(expect.any(Blob), {
      imageOrientation: 'from-image',
      resizeWidth: 512,
      resizeHeight: 768,
      resizeQuality: 'medium',
    });
    expect(context.drawImage).toHaveBeenCalledWith(im, 0, 0, 512, 768);
    expect(im.close).toHaveBeenCalledOnce();
    expect(worker.postMessage).toHaveBeenCalledWith({
      kind: 'suggestion',
      crop: findDocumentCrop(resized),
    });
    const leftPx = worker.postMessage.mock.calls[0]?.[0].crop.xRatio * 512;
    expect(leftPx).toBeGreaterThanOrEqual(116);
    expect(leftPx).toBeLessThanOrEqual(120);
  });

  it.each(['OffscreenCanvas', 'createImageBitmap'])(
    'preserves manual fallback with no %s',
    async (capability) => {
      const fetchPreview = vi.fn();
      vi.stubGlobal('fetch', fetchPreview);
      vi.stubGlobal('OffscreenCanvas', class {});
      vi.stubGlobal('createImageBitmap', vi.fn());
      vi.stubGlobal(capability, undefined);
      const worker = await startWorker();
      await worker.onmessage!({ data: preview });
      expect(worker.postMessage).toHaveBeenCalledWith({ kind: 'unavailable' });
      expect(fetchPreview).not.toHaveBeenCalled();
    }
  );
});
