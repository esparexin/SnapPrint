import { describe, expect, it } from 'vitest';
import { createTestApp } from './auth-test-helper.js';
import { signSessionToken } from './session-token.js';

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64'
);
const JPEG_SIG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1]);

function buildMultipart(filename: string, contentType: string, content: Buffer) {
  const boundary = '----PngTestBoundary' + Math.random().toString(36).slice(2);
  const head = `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`;
  const tail = `\r\n--${boundary}--\r\n`;
  return {
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
    payload: Buffer.concat([Buffer.from(head), content, Buffer.from(tail)]),
  };
}

describe('PNG Upload MIME Normalization & Verification', () => {
  async function seed() {
    const ctx = await createTestApp();
    const studioId = 'studio_png_1';
    const slug = 'png-studio';
    const sessionId = 'sess_png_1234567890abcdef';
    const expiresAt = new Date(Date.now() + 3600_000).toISOString();
    ctx.studios.push({
      id: studioId,
      slug,
      name: 'PNG Studio',
      status: 'active',
      settings: { currency: 'INR', maxActivePrinters: 2, autoApproveOrders: false },
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    ctx.qrSessions.push({
      sessionId,
      studioId,
      status: 'active',
      createdAt: new Date(),
      expiresAt: new Date(expiresAt),
    });
    const token = signSessionToken(
      { sessionId, studioId, expiresAt },
      'test-session-secret-at-least-32-chars-long!'
    );
    return { ctx, slug, sessionId, token };
  }

  it.each([
    ['photo.png', 'image/png', PNG_1X1, 'image/png'],
    ['legacy.png', 'image/x-png', PNG_1X1, 'image/png'],
    ['upper.png', 'IMAGE/PNG; charset=utf-8', PNG_1X1, 'image/png'],
    ['binary.png', 'application/octet-stream', PNG_1X1, 'image/png'],
  ])('accepts %s (%s) and persists authoritative %s', async (name, ctype, bytes, expectedMime) => {
    const { ctx, slug, sessionId, token } = await seed();
    const mp = buildMultipart(name, ctype, bytes);
    const res = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${slug}/sessions/${sessionId}/assets/upload`,
      headers: { authorization: `Bearer ${token}`, ...mp.headers },
      payload: mp.payload,
    });
    expect(res.statusCode).toBe(201);
    const asset = JSON.parse(res.payload);
    expect(asset.mimeType).toBe(expectedMime);
    expect(asset.widthPx).toBe(1);
    expect(asset.heightPx).toBe(1);
  });

  it('rejects spoofed PNG declaration masking JPEG bytes with 400 SPOOFED_MIME_TYPE', async () => {
    const { ctx, slug, sessionId, token } = await seed();
    const mp = buildMultipart('spoofed.png', 'image/png', JPEG_SIG);
    const res = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${slug}/sessions/${sessionId}/assets/upload`,
      headers: { authorization: `Bearer ${token}`, ...mp.headers },
      payload: mp.payload,
    });
    expect(res.statusCode).toBe(400);
    expect(JSON.parse(res.payload).code).toBe('SPOOFED_MIME_TYPE');
  });
});
