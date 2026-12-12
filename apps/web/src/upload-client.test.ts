import { describe, expect, it, vi, beforeEach } from 'vitest';
import {
  deleteSessionPhoto,
  fetchSessionDocumentBlob,
  getPhotoPreviewUrl,
  listSessionPhotos,
  uploadPhotoBinary,
} from './upload-client.js';

describe('Upload Client Layer', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('builds canonical preview URL correctly', () => {
    const url = getPhotoPreviewUrl('koramangala-studio', 'sess_123', 'asset_abc');
    expect(url).toContain(
      '/public/studios/koramangala-studio/sessions/sess_123/assets/asset_abc/preview'
    );
  });

  it('appends token query parameter when provided', () => {
    const url = getPhotoPreviewUrl('koramangala-studio', 'sess_123', 'asset_abc', 'my-token-123');
    expect(url).toContain(
      '/public/studios/koramangala-studio/sessions/sess_123/assets/asset_abc/preview?token=my-token-123'
    );
  });

  it('uploads binary photo and parses asset record', async () => {
    const mockAsset = {
      assetId: 'asset_1234567890123456',
      studioId: 'studio_alpha',
      sessionId: 'sess_valid_1234567890',
      originalFilename: 'test.png',
      mimeType: 'image/png',
      fileSizeBytes: 1024,
      widthPx: 800,
      heightPx: 600,
      storageKey: 'studios/studio_alpha/sessions/sess_valid_1234567890/asset_1/test.png',
      createdAt: new Date().toISOString(),
    };

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => mockAsset,
    });

    const file = new File([new Uint8Array([1, 2, 3])], 'test.png', { type: 'image/png' });
    const result = await uploadPhotoBinary(
      '/public/studios/s1/sessions/sess_1/assets/upload',
      file,
      'token',
      undefined,
      mockFetch as unknown as typeof fetch
    );

    expect(result.assetId).toBe('asset_1234567890123456');
    expect(result.widthPx).toBe(800);
  });

  it('lists session photos and deletes photo successfully', async () => {
    const mockList = {
      assets: [
        {
          assetId: 'asset_1111111111111111',
          studioId: 'studio_alpha',
          sessionId: 'sess_valid_1234567890',
          originalFilename: 'photo.jpg',
          mimeType: 'image/jpeg',
          fileSizeBytes: 2048,
          storageKey: 'studios/s1/sessions/sess_valid/asset_1/photo.jpg',
          createdAt: new Date().toISOString(),
        },
      ],
      totalCount: 1,
    };

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => mockList,
    });

    const photos = await listSessionPhotos(
      's1',
      'sess_1',
      'token',
      mockFetch as unknown as typeof fetch
    );
    expect(photos).toHaveLength(1);

    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({ success: true }),
    });

    await expect(
      deleteSessionPhoto(
        's1',
        'sess_1',
        'asset_1111111111111111',
        'token',
        mockFetch as unknown as typeof fetch
      )
    ).resolves.not.toThrow();
  });

  it('fetches session document preview as a blob with Bearer auth and surfaces 404 errors', async () => {
    const pdfBlob = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
    const mockFetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      headers: new Headers({ 'content-type': 'application/pdf' }),
      blob: async () => pdfBlob,
    });

    const result = await fetchSessionDocumentBlob(
      'vikram-mobiles',
      'sess_1',
      'asset_1',
      'tok_123',
      undefined,
      mockFetch as unknown as typeof fetch
    );
    expect(result.mimeType).toBe('application/pdf');
    expect(result.blob).toBe(pdfBlob);
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining(
        '/public/studios/vikram-mobiles/sessions/sess_1/assets/asset_1/preview'
      ),
      expect.objectContaining({
        method: 'GET',
        headers: { Authorization: 'Bearer tok_123' },
      })
    );

    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 404,
      json: async () => ({ code: 'ASSET_NOT_FOUND', message: 'Document asset was not found.' }),
    });

    await expect(
      fetchSessionDocumentBlob(
        'vikram-mobiles',
        'sess_1',
        'asset_missing',
        'tok_123',
        undefined,
        mockFetch as unknown as typeof fetch
      )
    ).rejects.toMatchObject({ statusCode: 404, code: 'ASSET_NOT_FOUND' });
  });
  it('reuses preview bytes only after an authenticated conditional response', async () => {
    const cached = { blob: new Blob(['%PDF']), mimeType: 'application/pdf', etag: '"preview-1"' };
    const mockFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { status: 304 }))
      .mockResolvedValueOnce(
        Response.json({ code: 'DOCUMENT_EXPIRED', message: 'Document expired' }, { status: 410 })
      );
    const preview = () =>
      fetchSessionDocumentBlob(
        'vikram-mobiles',
        'sess_1',
        'asset_1',
        'tok_123',
        undefined,
        mockFetch,
        cached
      );
    await expect(preview()).resolves.toBe(cached);
    expect(mockFetch).toHaveBeenCalledWith(
      expect.stringContaining('/preview'),
      expect.objectContaining({
        headers: { Authorization: 'Bearer tok_123', 'If-None-Match': '"preview-1"' },
      })
    );
    await expect(preview()).rejects.toMatchObject({ statusCode: 410, code: 'DOCUMENT_EXPIRED' });
  });
});
