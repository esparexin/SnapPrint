import { describe, expect, it } from 'vitest';
import { canAuthorizePrint } from '@snapprint/domain';
import { hashPassword } from '@snapprint/domain/server';
import { createTestApp } from './auth-test-helper.js';
import { signSessionToken } from './session-token.js';

describe('Document Preview Access & Tenant Isolation Security', () => {
  async function seedPreviewSecurityEnv() {
    const ctx = await createTestApp();
    const secret = 'test-session-secret-at-least-32-chars-long!';
    const studioA = 'studio_preview_alpha';
    const studioB = 'studio_preview_beta';
    const sessionId = 'sess_preview_sec_12345678';
    const assetId = 'ast_preview_sec_12345678';
    const storageKey = `studios/${studioA}/sessions/${sessionId}/${assetId}/doc.pdf`;
    const expiresAt = new Date(Date.now() + 7200000).toISOString();
    const passwordHash = await hashPassword('Password123!');

    ctx.studios.push(
      {
        id: studioA,
        slug: 'alpha-shop',
        name: 'Alpha Shop',
        status: 'active',
        settings: { currency: 'INR', autoApproveOrders: false, paymentPolicy: 'payment_required' },
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: studioB,
        slug: 'beta-shop',
        name: 'Beta Shop',
        status: 'active',
        settings: { currency: 'INR', autoApproveOrders: false, paymentPolicy: 'payment_required' },
        createdAt: new Date(),
        updatedAt: new Date(),
      }
    );

    ctx.qrSessions.push({
      sessionId,
      studioId: studioA,
      status: 'active',
      createdAt: new Date(),
      expiresAt: new Date(expiresAt),
    });

    const pdfBytes = Buffer.from('%PDF-1.4\n%%EOF');
    await ctx.storage.put(storageKey, pdfBytes, 'application/pdf');
    ctx.photoAssets.push({
      assetId,
      studioId: studioA,
      sessionId,
      originalFilename: 'doc.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: pdfBytes.length,
      pageCount: 1,
      storageKey,
      createdAt: new Date(),
    });

    ctx.orders.push({
      orderId: 'ord_preview_sec_123456',
      orderNumber: 'ORD-SEC-1',
      studioId: studioA,
      sessionId,
      idempotencyKey: 'idem_preview_sec_1',
      items: [
        {
          assetId,
          filename: 'doc.pdf',
          paperSize: 'A4',
          colorMode: 'black_and_white',
          sides: 'single_sided',
          orientation: 'portrait',
          scaling: 'fit_to_page',
          pageSelection: 'all',
          copies: 1,
          documentPageCount: 1,
          selectedPagesCount: 1,
          sheetsCount: 1,
          unitPriceMinor: 200,
          subtotalMinor: 200,
        },
      ],
      totalSheets: 1,
      totalAmountMinor: 200,
      currency: 'INR',
      status: 'submitted',
      paymentStatus: 'UNPAID',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    ctx.users.push({
      id: 'usr_preview_op',
      email: 'op-alpha@snapprint.test',
      name: 'Alpha Op',
      passwordHash,
      status: 'active',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    ctx.memberships.push({
      userId: 'usr_preview_op',
      studioId: studioA,
      role: 'studio_staff',
      status: 'active',
      createdAt: new Date(),
    });

    const loginRes = await ctx.app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'op-alpha@snapprint.test', password: 'Password123!' },
    });
    const cookie = loginRes.cookies[0];
    const token = signSessionToken({ sessionId, studioId: studioA, expiresAt }, secret);
    return { ctx, studioA, studioB, sessionId, assetId, token, cookie };
  }

  it('enforces studio ownership and nosniff headers on customer preview', async () => {
    const { ctx, sessionId, assetId, token } = await seedPreviewSecurityEnv();

    const wrongTenant = await ctx.app.inject({
      method: 'GET',
      url: `/public/studios/beta-shop/sessions/${sessionId}/assets/${assetId}/preview`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(wrongTenant.statusCode).toBe(403);
    expect(JSON.parse(wrongTenant.payload).code).toBe('TENANT_MISMATCH');

    const ownTenant = await ctx.app.inject({
      method: 'GET',
      url: `/public/studios/alpha-shop/sessions/${sessionId}/assets/${assetId}/preview`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(ownTenant.statusCode).toBe(200);
    expect(ownTenant.headers['x-content-type-options']).toBe('nosniff');
    expect(ownTenant.headers['cache-control']).toBe('private, no-store');
  });

  it('rejects a matching preview validator for another session, an expired token, or a deleted asset', async () => {
    const { ctx, studioA, sessionId, assetId, token } = await seedPreviewSecurityEnv();
    const url = (id: string) =>
      `/public/studios/alpha-shop/sessions/${id}/assets/${assetId}/preview`;
    const request = (id: string, bearer: string, etag?: string) =>
      ctx.app.inject({
        url: url(id),
        headers: { authorization: `Bearer ${bearer}`, ...(etag ? { 'if-none-match': etag } : {}) },
      });
    const issueToken = (id: string, expiresAt: number) =>
      signSessionToken(
        { sessionId: id, studioId: studioA, expiresAt: new Date(expiresAt).toISOString() },
        'test-session-secret-at-least-32-chars-long!'
      );
    try {
      const etag = String((await request(sessionId, token)).headers.etag);
      expect((await request(sessionId, token, etag)).statusCode).toBe(304);
      const other = 'sess_preview_other12345678';
      expect((await request(other, issueToken(other, Date.now() + 60_000), etag)).statusCode).toBe(
        404
      );
      expect(
        (await request(sessionId, issueToken(sessionId, Date.now() - 60_000), etag)).statusCode
      ).toBe(401);
      await ctx.db
        .collection('photo_assets')
        .updateOne(
          { studioId: studioA, sessionId, assetId },
          { $set: { deletionStatus: 'deleted' } }
        );
      expect((await request(sessionId, token, etag)).statusCode).toBe(410);
    } finally {
      await ctx.app.close();
    }
  });

  it('exposes authorized operator /preview without /download and separates payment gating', async () => {
    const { ctx, studioA, studioB, assetId, cookie } = await seedPreviewSecurityEnv();
    const previewUrl = `/studios/${studioA}/orders/ord_preview_sec_123456/documents/${assetId}/preview`;
    const downloadUrl = `/studios/${studioA}/orders/ord_preview_sec_123456/documents/${assetId}/download`;

    // Legacy download endpoint is not exposed
    const legacyRes = await ctx.app.inject({
      method: 'GET',
      url: downloadUrl,
      cookies: { [cookie.name]: cookie.value },
    });
    expect(legacyRes.statusCode).toBe(404);

    // Unauthenticated & cross-tenant operator access rejected
    expect((await ctx.app.inject({ method: 'GET', url: previewUrl })).statusCode).toBe(401);
    const crossTenant = await ctx.app.inject({
      method: 'GET',
      url: `/studios/${studioB}/orders/ord_preview_sec_123456/documents/${assetId}/preview`,
      cookies: { [cookie.name]: cookie.value },
    });
    expect(crossTenant.statusCode).toBe(403);

    // Authorized studio operator can preview unpaid order for verification
    const previewRes = await ctx.app.inject({
      method: 'GET',
      url: previewUrl,
      cookies: { [cookie.name]: cookie.value },
    });
    expect(previewRes.statusCode).toBe(200);
    expect(previewRes.headers['x-content-type-options']).toBe('nosniff');
    expect(previewRes.headers['cache-control']).toBe('private, no-store');

    // Physical print authorization still blocks UNPAID order unless PAID/override
    expect(canAuthorizePrint({ orderPaymentStatus: 'UNPAID' })).toEqual({
      allowed: false,
      reason: 'PAYMENT_REQUIRED_BEFORE_PRINT',
    });
  });
});
