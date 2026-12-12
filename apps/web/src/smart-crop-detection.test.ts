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
    expect(crop).not.toBeNull();
    if (!crop) return;
    const bounds = {
      left: crop.xRatio * 128,
      top: crop.yRatio * 192,
      right: (crop.xRatio + crop.widthRatio) * 128,
      bottom: (crop.yRatio + crop.heightRatio) * 192,
    };
    expect(rectangle.x - bounds.left).toBeGreaterThanOrEqual(0);
    expect(rectangle.y - bounds.top).toBeGreaterThanOrEqual(0);
    expect(bounds.right - rectangle.x - rectangle.width).toBeGreaterThanOrEqual(0);
    expect(bounds.bottom - rectangle.y - rectangle.height).toBeGreaterThanOrEqual(0);
    expect(rectangle.x - bounds.left).toBeLessThanOrEqual(5);
    expect(rectangle.y - bounds.top).toBeLessThanOrEqual(5);
    expect(bounds.right - rectangle.x - rectangle.width).toBeLessThanOrEqual(5);
    expect(bounds.bottom - rectangle.y - rectangle.height).toBeLessThanOrEqual(5);
  });

  it('declines negligible, absent, and ambiguous boundaries', () => {
    expect(findDocumentCrop(createDocumentRaster(128, 192, [], 100, 100))).toBeNull();
    expect(findDocumentCrop(createDocumentRaster(128, 192, [rectangle], 100, 105))).toBeNull();
    expect(
      findDocumentCrop(
        createDocumentRaster(192, 192, [
          { ...rectangle, x: 15 },
          { ...rectangle, x: 105 },
        ])
      )
    ).toBeNull();
  });

  it('keeps the frame edge when the other three sides are well supported', () => {
    const crop = findDocumentCrop(createDocumentRaster(128, 192, [{ ...rectangle, x: 0 }]));
    expect(crop?.xRatio).toBe(0);
    expect(crop?.widthRatio).toBeCloseTo(rectangle.width / 128, 1);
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
    expect(leftPx).toBeGreaterThanOrEqual(115);
    expect(leftPx).toBeLessThanOrEqual(120);
  });

  it('falls back if the worker cannot decode the source', async () => {
    vi.stubGlobal(
      'OffscreenCanvas',
      class {
        getContext() {
          return {};
        }
      }
    );
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(new Blob(['original'])))
    );
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => {
        throw new Error('decode failed');
      })
    );
    const worker = await startWorker();
    await worker.onmessage!({ data: preview });
    expect(worker.postMessage).toHaveBeenCalledWith({ kind: 'unavailable' });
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
