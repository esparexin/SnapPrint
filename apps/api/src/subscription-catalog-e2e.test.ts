import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { seedPlatformEnvironment } from './platform-admin-test-helper.js';

describe('Subscription Catalog End-to-End Integration (Option A)', () => {
  const signWebhook = (body: string) =>
    crypto.createHmac('sha256', 'mock_webhook_secret').update(body).digest('hex');

  it('connects admin plans to studio checkout, snapshots price/duration, and blocks retired plans', async () => {
    const { app, login, db } = await seedPlatformEnvironment();
    const adminCookie = await login('superadmin@snapprint.in');
    const ownerCookie = await login('owner@example.com');

    // 1. Admin creates a custom promotional plan and retires it from a later step
    const createRes = await app.inject({
      method: 'POST',
      url: '/admin/plans',
      cookies: { [adminCookie.name]: adminCookie.value },
      payload: {
        id: 'promo_31',
        name: 'Promo 31-Day Plan',
        durationDays: 31,
        priceRupees: 299,
        category: 'paid',
        isActive: true,
      },
    });
    expect(createRes.statusCode).toBe(201);

    // 2. Studio operator sees active custom plan in /subscription/plans
    const listRes = await app.inject({
      method: 'GET',
      url: '/studios/studio_one/subscription/plans',
      cookies: { [ownerCookie.name]: ownerCookie.value },
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().plans.some((p: { id: string }) => p.id === 'promo_31')).toBe(true);

    // 3. Studio creates subscription order using catalog price (29900 paise) & duration (31 days)
    const orderRes = await app.inject({
      method: 'POST',
      url: '/studios/studio_one/subscription/order',
      cookies: { [ownerCookie.name]: ownerCookie.value },
      payload: { plan: 'promo_31' },
    });
    expect(orderRes.statusCode).toBe(201);
    const orderBody = orderRes.json();
    expect(orderBody.amountMinor).toBe(29900);
    expect(orderBody.durationDays).toBe(31);

    // 4. Admin updates price/duration and deactivates plan WHILE order payment is in flight
    await app.inject({
      method: 'PUT',
      url: '/admin/plans/promo_31',
      cookies: { [adminCookie.name]: adminCookie.value },
      payload: { durationDays: 60, priceRupees: 999, isActive: false },
    });

    // 5. Historical order verification + concurrent webhook still honor 31-day snapshot ONCE
    const subBefore = await db.collection('subscriptions').findOne({ studioId: 'studio_one' });
    const prevExpMs = new Date(subBefore!.expiresAt as Date).getTime();

    const whBody = JSON.stringify({
      id: 'evt_sub_snapshot_1',
      event: 'payment.captured',
      created_at: Math.floor(Date.now() / 1000),
      payload: {
        payment: {
          entity: { id: 'pay_sub_snap_1', order_id: orderBody.gatewayOrderId, status: 'captured' },
        },
      },
    });
    const [verifyRes, whRes] = await Promise.all([
      app.inject({
        method: 'POST',
        url: '/studios/studio_one/subscription/verify',
        cookies: { [ownerCookie.name]: ownerCookie.value },
        payload: {
          gatewayOrderId: orderBody.gatewayOrderId,
          gatewayPaymentId: 'pay_sub_snap_1',
          gatewaySignature: 'mock_valid_sig',
        },
      }),
      app.inject({
        method: 'POST',
        url: '/webhooks/razorpay',
        headers: {
          'x-razorpay-signature': signWebhook(whBody),
          'content-type': 'application/json',
        },
        payload: whBody,
      }),
    ]);
    expect(verifyRes.statusCode).toBe(200);
    expect(whRes.statusCode).toBe(200);

    const subAfter = await db.collection('subscriptions').findOne({ studioId: 'studio_one' });
    expect(subAfter?.plan).toBe('promo_31');
    expect(new Date(subAfter!.expiresAt as Date).getTime() - prevExpMs).toBe(31 * 86_400_000);

    // 6. New order for inactive/retired plan is blocked
    const retiredOrderRes = await app.inject({
      method: 'POST',
      url: '/studios/studio_one/subscription/order',
      cookies: { [ownerCookie.name]: ownerCookie.value },
      payload: { plan: 'promo_31' },
    });
    expect(retiredOrderRes.statusCode).toBe(400);
    expect(retiredOrderRes.json().code).toBe('PLAN_UNAVAILABLE');

    // 7. Admin studio list validates custom plan ID cleanly
    const studiosRes = await app.inject({
      method: 'GET',
      url: '/admin/studios',
      cookies: { [adminCookie.name]: adminCookie.value },
    });
    expect(studiosRes.statusCode).toBe(200);
    const s1 = studiosRes.json().studios.find((s: { id: string }) => s.id === 'studio_one');
    expect(s1.subscription.plan).toBe('promo_31');

    await app.close();
  });

  it('uses admin-configured trial duration and blocks deactivated trial plan', async () => {
    const { app, login, db } = await seedPlatformEnvironment();
    const adminCookie = await login('superadmin@snapprint.in');
    const ownerCookie = await login('owner@example.com');

    await app.inject({
      method: 'PUT',
      url: '/admin/plans/free',
      cookies: { [adminCookie.name]: adminCookie.value },
      payload: { durationDays: 14 },
    });

    await db.collection('subscriptions').deleteMany({ studioId: 'studio_one' });
    const trialRes = await app.inject({
      method: 'POST',
      url: '/studios/studio_one/subscription/trial',
      cookies: { [ownerCookie.name]: ownerCookie.value },
    });
    expect(trialRes.statusCode).toBe(201);
    const sub = trialRes.json().subscription;
    expect(new Date(sub.expiresAt).getTime() - new Date(sub.startsAt).getTime()).toBe(
      14 * 86_400_000
    );

    await app.inject({
      method: 'PUT',
      url: '/admin/plans/free',
      cookies: { [adminCookie.name]: adminCookie.value },
      payload: { isActive: false },
    });
    await db.collection('subscriptions').deleteMany({ studioId: 'studio_one' });
    const blockedTrial = await app.inject({
      method: 'POST',
      url: '/studios/studio_one/subscription/trial',
      cookies: { [ownerCookie.name]: ownerCookie.value },
    });
    expect(blockedTrial.statusCode).toBe(400);
    expect(blockedTrial.json().code).toBe('PLAN_UNAVAILABLE');

    await app.close();
  });
});
