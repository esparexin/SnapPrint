import { describe, expect, it, vi } from 'vitest';
import { DOCUMENT_EXPIRED_PRINT_MESSAGE } from '@snapprint/domain';
import { hashPassword } from '@snapprint/domain/server';
import { createTestApp } from './auth-test-helper.js';
import {
  makeRetentionAsset,
  makeRetentionOrderItem,
  seedRetentionEnv,
} from './document-retention-test-helper.js';
import { CloudinaryStorageService } from './storage/cloudinary-storage-service.js';
import { MemoryStorageService } from './storage/storage-service.js';

describe('Document 24-Hour Retention: Storefront, Storage Outcomes & Tenant Isolation', () => {
  it('enforces 24h expiry across storefront quote/order/preview/list without extending deadline', async () => {
    const env = await seedRetentionEnv();
    const expiredAt = new Date(Date.now() - 24 * 60 * 60 * 1000 - 1000);
    const activeAt = new Date(Date.now() - 60 * 60 * 1000);
    const expiredAsset = makeRetentionAsset(
      env.studioId,
      env.sessionId,
      'asset_expired_store_1234',
      expiredAt,
      'expired.pdf'
    );
    const activeAsset = makeRetentionAsset(
      env.studioId,
      env.sessionId,
      'asset_active_store_12345',
      activeAt,
      'active.pdf'
    );

    await env.storage.put(
      expiredAsset.storageKey,
      new TextEncoder().encode('%PDF-1.4 exp'),
      'application/pdf'
    );
    await env.storage.put(
      activeAsset.storageKey,
      new TextEncoder().encode('%PDF-1.4 act'),
      'application/pdf'
    );
    env.photoAssets.push(expiredAsset, activeAsset);

    const listRes = await env.app.inject({
      method: 'GET',
      url: `/public/studios/${env.slug}/sessions/${env.sessionId}/assets`,
      headers: { authorization: `Bearer ${env.token}` },
    });
    expect(listRes.statusCode).toBe(200);
    const listBody = listRes.json();
    expect(listBody.assets.map((a: { assetId: string }) => a.assetId)).toEqual([
      'asset_active_store_12345',
    ]);
    expect(listBody.serverTime).toBeDefined();

    const prevRes = await env.app.inject({
      method: 'GET',
      url: `/public/studios/${env.slug}/sessions/${env.sessionId}/assets/${expiredAsset.assetId}/preview`,
      headers: { authorization: `Bearer ${env.token}` },
    });
    expect(prevRes.statusCode).toBe(410);
    expect(prevRes.headers['cache-control']).toBe('private, no-store');
    expect(prevRes.json().code).toBe('DOCUMENT_EXPIRED');

    const quoteRes = await env.app.inject({
      method: 'POST',
      url: `/public/studios/${env.slug}/sessions/${env.sessionId}/quote`,
      headers: { authorization: `Bearer ${env.token}` },
      payload: { items: [{ assetId: expiredAsset.assetId }] },
    });
    expect(quoteRes.statusCode).toBe(410);
    expect(quoteRes.json().message).toBe(DOCUMENT_EXPIRED_PRINT_MESSAGE);

    const ordRes = await env.app.inject({
      method: 'POST',
      url: `/public/studios/${env.slug}/sessions/${env.sessionId}/orders`,
      headers: { authorization: `Bearer ${env.token}` },
      payload: { idempotencyKey: 'idem_exp_1', items: [{ assetId: expiredAsset.assetId }] },
    });
    expect(ordRes.statusCode).toBe(410);
    expect(ordRes.json().message).toBe(DOCUMENT_EXPIRED_PRINT_MESSAGE);

    const activeOrdRes = await env.app.inject({
      method: 'POST',
      url: `/public/studios/${env.slug}/sessions/${env.sessionId}/orders`,
      headers: { authorization: `Bearer ${env.token}` },
      payload: {
        idempotencyKey: 'idem_act_1',
        items: [{ assetId: activeAsset.assetId, pageSelection: 'all' }],
      },
    });
    expect(activeOrdRes.statusCode).toBe(201);
    expect(activeOrdRes.json().items[0].expiresAt).toBe(activeAsset.expiresAt.toISOString());
  });

  it('distinguishes Cloudinary deleted, not_found, transient_failure, and permanent_failure outcomes', async () => {
    const cfg = { cloudName: 'demo', apiKey: 'key', apiSecret: 'sec' };

    const notFoundStorage = new CloudinaryStorageService(
      cfg,
      (async () =>
        new Response(JSON.stringify({ result: 'not found' }), { status: 200 })) as typeof fetch
    );
    expect(await notFoundStorage.deleteWithResult('studios/s1/a1/f.pdf')).toEqual({
      outcome: 'not_found',
    });

    const transientStorage = new CloudinaryStorageService(
      cfg,
      (async () => new Response('Server error', { status: 503 })) as typeof fetch
    );
    expect((await transientStorage.deleteWithResult('studios/s1/a1/f.pdf')).outcome).toBe(
      'transient_failure'
    );

    const permStorage = new CloudinaryStorageService(
      cfg,
      (async () => new Response('Unauthorized', { status: 401 })) as typeof fetch
    );
    expect((await permStorage.deleteWithResult('studios/s1/a1/f.pdf')).outcome).toBe(
      'permanent_failure'
    );
  });

  it('rejects manual Delete Now when storage fails transiently and enforces cross-tenant isolation', async () => {
    const ctx = await createTestApp();
    const hash = await hashPassword('Password123!');
    ctx.users.push(
      {
        id: 'u_a',
        email: 'a@test.com',
        name: 'Owner A',
        passwordHash: hash,
        status: 'active',
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: 'u_b',
        email: 'b@test.com',
        name: 'Owner B',
        passwordHash: hash,
        status: 'active',
        createdAt: new Date(),
        updatedAt: new Date(),
      }
    );
    ctx.studios.push(
      {
        id: 'std_iso_a',
        slug: 'iso-a',
        name: 'Iso A',
        status: 'active',
        settings: { currency: 'INR', autoApproveOrders: false },
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: 'std_iso_b',
        slug: 'iso-b',
        name: 'Iso B',
        status: 'active',
        settings: { currency: 'INR', autoApproveOrders: false },
        createdAt: new Date(),
        updatedAt: new Date(),
      }
    );
    ctx.memberships.push(
      {
        userId: 'u_a',
        studioId: 'std_iso_a',
        role: 'studio_owner',
        status: 'active',
        createdAt: new Date(),
      },
      {
        userId: 'u_b',
        studioId: 'std_iso_b',
        role: 'studio_owner',
        status: 'active',
        createdAt: new Date(),
      }
    );
    const assetA = makeRetentionAsset(
      'std_iso_a',
      'sess_iso_a_123456',
      'asset_iso_a_12345678',
      new Date(),
      'a.pdf'
    );
    ctx.photoAssets.push(assetA);
    ctx.orders.push({
      orderId: 'ord_iso_a_12345678',
      orderNumber: 'ORD-IA1',
      studioId: 'std_iso_a',
      sessionId: 'sess_iso_a_123456',
      idempotencyKey: 'idem_ia1',
      items: [makeRetentionOrderItem(assetA.assetId, 'a.pdf')],
      totalSheets: 1,
      totalAmountMinor: 100,
      currency: 'INR',
      status: 'completed',
      paymentStatus: 'PAID',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    vi.spyOn(ctx.storage as MemoryStorageService, 'deleteWithResult').mockResolvedValueOnce({
      outcome: 'transient_failure',
      errorMessage: 'Storage unavailable',
    });

    const loginA = await ctx.app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'a@test.com', password: 'Password123!' },
    });
    const loginB = await ctx.app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'b@test.com', password: 'Password123!' },
    });

    const crossDel = await ctx.app.inject({
      method: 'DELETE',
      url: `/studios/std_iso_a/orders/ord_iso_a_12345678/documents/${assetA.assetId}`,
      cookies: { [loginB.cookies[0]!.name]: loginB.cookies[0]!.value },
    });
    expect(crossDel.statusCode).toBe(403);

    const failDel = await ctx.app.inject({
      method: 'DELETE',
      url: `/studios/std_iso_a/orders/ord_iso_a_12345678/documents/${assetA.assetId}`,
      cookies: { [loginA.cookies[0]!.name]: loginA.cookies[0]!.value },
    });
    expect(failDel.statusCode).toBe(502);
    const ordAfterFail = await ctx.db
      .collection('orders')
      .findOne({ orderId: 'ord_iso_a_12345678' });
    expect((ordAfterFail?.items as Array<{ isDeleted?: boolean }>)[0]?.isDeleted).not.toBe(true);
  });
});
