import { describe, expect, it } from 'vitest';
import { createTestApp } from './auth-test-helper.js';
import { signSessionToken } from './session-token.js';

function buildMultipart(filename: string, contentType: string, content: Buffer) {
  const boundary = '----SnapPrintBoundary' + Math.random().toString(36).substring(2);
  const prefix = `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${contentType}\r\n\r\n`;
  const suffix = `\r\n--${boundary}--\r\n`;
  const body = Buffer.concat([Buffer.from(prefix), content, Buffer.from(suffix)]);
  return {
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
    payload: body,
  };
}

describe('Secure Document & Photo Upload Lifecycle', () => {
  async function seedTestSession() {
    const ctx = await createTestApp();
    const studioId = 'studio_alpha';
    const slug = 'alpha-studio';
    const sessionId = 'sess_valid_1234567890abcdef';
    const secret = 'test-session-secret-at-least-32-chars-long!';
    const expiresAt = new Date(Date.now() + 7200000).toISOString();

    ctx.studios.push({
      id: studioId,
      slug,
      name: 'Alpha Studio',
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

    const token = signSessionToken({ sessionId, studioId, expiresAt }, secret);
    return { ctx, studioId, slug, sessionId, token, expiresAt };
  }

  it('completes upload intent handshake with private storage key', async () => {
    const { ctx, slug, sessionId, token } = await seedTestSession();

    const res = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${slug}/sessions/${sessionId}/assets/intent`,
      headers: { authorization: `Bearer ${token}` },
      payload: { filename: 'document.pdf', fileSizeBytes: 1024, mimeType: 'application/pdf' },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.payload);
    expect(body.assetId).toBeDefined();
    expect(body.storageKey).toContain(`studios/studio_alpha/sessions/${sessionId}/`);
    expect(body.uploadUrl).toContain(`/public/studios/${slug}/sessions/${sessionId}/assets/upload`);
  });

  it('rejects intent on cross-tenant or mismatched session', async () => {
    const { ctx, slug, token } = await seedTestSession();

    const res = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${slug}/sessions/sess_tampered_id/assets/intent`,
      headers: { authorization: `Bearer ${token}` },
      payload: { filename: 'photo.jpg', fileSizeBytes: 1024, mimeType: 'image/jpeg' },
    });

    expect(res.statusCode).toBe(403);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('SESSION_MISMATCH');
  });

  it('rejects intent without session token with 401', async () => {
    const { ctx, slug, sessionId } = await seedTestSession();

    const res = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${slug}/sessions/${sessionId}/assets/intent`,
      payload: { filename: 'photo.jpg', fileSizeBytes: 1024, mimeType: 'image/jpeg' },
    });

    expect(res.statusCode).toBe(401);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('MISSING_SESSION_TOKEN');
  });

  it('uploads valid PDF document, extracts page count and stores privately', async () => {
    const { ctx, slug, sessionId, token } = await seedTestSession();

    const pdfContent = Buffer.from(
      '%PDF-1.4\n1 0 obj\n<< /Type /Pages /Count 5 /Kids [] >>\nendobj\ntrailer\n%%EOF'
    );
    const multipart = buildMultipart('invoice.pdf', 'application/pdf', pdfContent);

    const res = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${slug}/sessions/${sessionId}/assets/upload`,
      headers: { authorization: `Bearer ${token}`, ...multipart.headers },
      payload: multipart.payload,
    });

    expect(res.statusCode).toBe(201);
    const asset = JSON.parse(res.payload);
    expect(asset.originalFilename).toBe('invoice.pdf');
    expect(asset.mimeType).toBe('application/pdf');
    expect(asset.pageCount).toBe(5);
    expect(ctx.photoAssets).toHaveLength(1);
  });

  it('rejects spoofed MIME type and malicious executable payloads', async () => {
    const { ctx, slug, sessionId, token } = await seedTestSession();

    const fakeExe = Buffer.from('MZ\x90\x00\x03\x00\x00\x00\x04\x00\x00\x00malicious_binary');
    const multipart = buildMultipart('trojan.png', 'image/png', fakeExe);

    const res = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${slug}/sessions/${sessionId}/assets/upload`,
      headers: { authorization: `Bearer ${token}`, ...multipart.headers },
      payload: multipart.payload,
    });

    expect(res.statusCode).toBe(400);
    const body = JSON.parse(res.payload);
    expect(body.code).toBe('INVALID_FILE_SIGNATURE');
    expect(ctx.photoAssets).toHaveLength(0);
  });

  it('serves document preview via query token authentication', async () => {
    const { ctx, slug, sessionId, token } = await seedTestSession();

    const pdfContent = Buffer.from(
      '%PDF-1.4\n1 0 obj\n<< /Type /Pages /Count 1 /Kids [] >>\nendobj\ntrailer\n%%EOF'
    );
    const multipart = buildMultipart('sample.pdf', 'application/pdf', pdfContent);

    const uploadRes = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${slug}/sessions/${sessionId}/assets/upload`,
      headers: { authorization: `Bearer ${token}`, ...multipart.headers },
      payload: multipart.payload,
    });
    expect(uploadRes.statusCode).toBe(201);
    const asset = JSON.parse(uploadRes.payload);

    // Preview via ?token= query parameter (for img / iframe tags)
    const previewRes = await ctx.app.inject({
      method: 'GET',
      url: `/public/studios/${slug}/sessions/${sessionId}/assets/${asset.assetId}/preview?token=${token}`,
    });

    expect(previewRes.statusCode).toBe(200);
    expect(previewRes.headers['content-type']).toBe('application/pdf');
    expect(previewRes.headers['x-content-type-options']).toBe('nosniff');
    expect(previewRes.rawPayload).toEqual(pdfContent);
  });

  it('uploads PDF without image dimensions and deletes assets with legacy BSON null fields', async () => {
    const { ctx, studioId, slug, sessionId, token } = await seedTestSession();

    const pdfContent = Buffer.from(
      '%PDF-1.4\n1 0 obj\n<< /Type /Pages /Count 2 /Kids [] >>\nendobj\ntrailer\n%%EOF'
    );
    const multipart = buildMultipart('scan.pdf', 'application/pdf', pdfContent);

    const uploadRes = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${slug}/sessions/${sessionId}/assets/upload`,
      headers: { authorization: `Bearer ${token}`, ...multipart.headers },
      payload: multipart.payload,
    });
    expect(uploadRes.statusCode).toBe(201);
    const uploaded = JSON.parse(uploadRes.payload);
    expect(uploaded.widthPx).toBeUndefined();
    expect(uploaded.heightPx).toBeUndefined();
    expect(uploaded.pageCount).toBe(2);

    // Simulate BSON null persisted on legacy record in MongoDB
    const stored = ctx.photoAssets.find((a) => a.assetId === uploaded.assetId)!;
    stored.widthPx = null;
    stored.heightPx = null;

    const listRes = await ctx.app.inject({
      method: 'GET',
      url: `/public/studios/${slug}/sessions/${sessionId}/assets`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(listRes.statusCode).toBe(200);
    expect(JSON.parse(listRes.payload).assets).toHaveLength(1);

    const del = (sid: string) =>
      ctx.app.inject({
        method: 'DELETE',
        url: `/public/studios/${slug}/sessions/${sid}/assets/${uploaded.assetId}`,
        headers: { authorization: `Bearer ${token}` },
      });

    // Cross-session delete must be rejected
    expect((await del('sess_other_12345678')).statusCode).toBe(403);

    // Referenced asset cannot be deleted while active order exists
    ctx.orders.push({
      orderId: 'ord_active_ref_1',
      orderNumber: 'ORD-REF1',
      studioId,
      sessionId,
      idempotencyKey: 'idem_ref_1',
      items: [
        {
          assetId: uploaded.assetId,
          filename: 'doc.pdf',
          paperSize: 'A4',
          colorMode: 'black_and_white',
          sides: 'single_sided',
          pageSelection: 'all',
          copies: 1,
          sheetsCount: 1,
          subtotalMinor: 200,
        },
      ],
      totalSheets: 1,
      totalAmountMinor: 200,
      currency: 'INR',
      status: 'submitted',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const blockedDel = await del(sessionId);
    expect(blockedDel.statusCode).toBe(409);
    expect(JSON.parse(blockedDel.payload).code).toBe('ASSET_IN_ORDER');
    ctx.orders.length = 0;

    // Authorized delete removes asset cleanly once unreferenced
    const deleteRes = await del(sessionId);
    expect(deleteRes.statusCode).toBe(200);
    expect(JSON.parse(deleteRes.payload)).toEqual({ success: true, assetId: uploaded.assetId });
    expect(ctx.photoAssets).toHaveLength(0);
    expect(studioId).toBe('studio_alpha');
  });
});
