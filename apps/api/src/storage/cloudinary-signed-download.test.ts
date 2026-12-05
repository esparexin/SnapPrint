import { describe, expect, it, vi } from 'vitest';
import { CloudinaryStorageService } from './cloudinary-storage-service.js';

describe('CloudinaryStorageService Signed Download Fallback', () => {
  const config = {
    cloudName: 'test_cloud',
    apiKey: 'test_key',
    apiSecret: 'test_secret',
    folder: 'Snapprint',
  };

  it('falls back to signed authenticated download when public CDN returns 401/404 and does not cache signed URL', async () => {
    const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46]);
    const mockFetch = vi.fn(async (input: string | URL) => {
      const url = String(input);
      if (url.startsWith('https://res.cloudinary.com/')) {
        return {
          ok: false,
          status: 401,
          headers: new Headers(),
          arrayBuffer: async () => new ArrayBuffer(0),
        };
      }
      if (url.startsWith('https://api.cloudinary.com/v1_1/test_cloud/raw/download?')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'application/pdf' }),
          arrayBuffer: async () => pdfBytes.buffer,
        };
      }
      return {
        ok: false,
        status: 404,
        headers: new Headers(),
        arrayBuffer: async () => new ArrayBuffer(0),
      };
    });

    const storage = new CloudinaryStorageService(config, mockFetch as unknown as typeof fetch);
    const key = 'studios/s1/sessions/sess1/asset1/document.pdf';
    const first = await storage.get(key);
    expect(first).not.toBeNull();
    expect(first?.data).toEqual(pdfBytes);
    expect(first?.mimeType).toBe('application/pdf');

    const signedCall = mockFetch.mock.calls.find(([u]) => String(u).includes('/raw/download?'));
    expect(signedCall).toBeDefined();
    const signedUrl = new URL(String(signedCall![0]));
    expect(signedUrl.searchParams.get('api_key')).toBe('test_key');
    expect(signedUrl.searchParams.get('type')).toBe('upload');
    expect(signedUrl.searchParams.get('public_id')).toBe(
      'Snapprint/studios/s1/sessions/sess1/asset1/document.pdf'
    );
    expect(signedUrl.searchParams.get('signature')).toBeTruthy();

    const callsBeforeSecond = mockFetch.mock.calls.length;
    const second = await storage.get(key);
    expect(second?.data).toEqual(pdfBytes);
    expect(String(mockFetch.mock.calls[callsBeforeSecond][0])).toContain(
      'https://res.cloudinary.com/'
    );
  });

  it('evicts stale cached secure_url on 401 and falls back to signed download', async () => {
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    const mockFetch = vi.fn(async (input: string | URL) => {
      const url = String(input);
      if (url.endsWith('/image/upload')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            secure_url: 'https://res.cloudinary.com/test_cloud/image/upload/v1/stale.png',
          }),
        };
      }
      if (url.startsWith('https://api.cloudinary.com/v1_1/test_cloud/image/download?')) {
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'image/png' }),
          arrayBuffer: async () => pngBytes.buffer,
        };
      }
      return {
        ok: false,
        status: 401,
        headers: new Headers(),
        arrayBuffer: async () => new ArrayBuffer(0),
      };
    });

    const storage = new CloudinaryStorageService(config, mockFetch as unknown as typeof fetch);
    const key = 'studios/s1/sessions/sess1/asset1/photo.png';
    await storage.put(key, pngBytes, 'image/png');
    const fetched = await storage.get(key);
    expect(fetched).not.toBeNull();
    expect(fetched?.data).toEqual(pngBytes);
    expect(fetched?.mimeType).toBe('image/png');
  });
});
