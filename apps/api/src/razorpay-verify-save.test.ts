import { describe, expect, it } from 'vitest';
import { hashPassword } from '@snapprint/domain/server';
import { createTestApp } from './auth-test-helper.js';
import { signSessionToken } from './session-token.js';

describe('Configurable Payment Modes & Razorpay Verify & Save (#224)', () => {
  async function seedOwnerStudio() {
    const ctx = await createTestApp();
    const now = new Date();
    ctx.users.push({
      id: 'usr_rzp_owner',
      email: 'rzp-owner@example.com',
      name: 'Owner',
      passwordHash: await hashPassword('Password123!'),
      status: 'active',
      createdAt: now,
      updatedAt: now,
    });
    const loginRes = await ctx.app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'rzp-owner@example.com', password: 'Password123!' },
    });
    const cookie = loginRes.cookies[0];
    const headers = { cookie: `${cookie.name}=${cookie.value}` };

    const studio = JSON.parse(
      (
        await ctx.app.inject({
          method: 'POST',
          url: '/studios',
          headers,
          payload: {
            name: 'Verify Save Shop',
            slug: 'verify-save-shop',
            location: { city: 'Hyderabad' },
          },
        })
      ).body
    );
    await ctx.db.collection('subscriptions').insertOne({
      studioId: studio.id,
      plan: 'quarterly',
      status: 'active',
      startsAt: now,
      expiresAt: new Date(Date.now() + 86400000 * 90),
      updatedAt: now,
    });
    await ctx.db.collection('agent_devices').insertOne({
      deviceId: 'dev_rzp_agent',
      studioId: studio.id,
      hostname: 'POS',
      osPlatform: 'win32',
      agentVersion: '1.0.0',
      deviceToken: 'dvt_rzp',
      status: 'active',
      lastHeartbeatAt: now,
      createdAt: now,
    });
    await ctx.db.collection('studio_printers').insertOne({
      id: 'prn_rzp_bw',
      studioId: studio.id,
      name: 'HP',
      role: 'active_bw',
      isColorSupported: false,
      supportedPaperSizes: ['A4'],
      status: 'online',
      isDefaultOsPrinter: true,
      lastSeenAt: now,
      createdAt: now,
      updatedAt: now,
    });
    const actRes = await ctx.app.inject({
      method: 'POST',
      url: `/studios/${studio.id}/activate`,
      headers,
      payload: { confirmReady: true },
    });
    expect(actRes.statusCode).toBe(200);
    return { ctx, studio, headers };
  }

  it('rejects online payment enablement and both-disabled configs before Razorpay confirmation', async () => {
    const { ctx, studio, headers } = await seedOwnerStudio();
    const patch = (suffix: string, payload: object) =>
      ctx.app.inject({ method: 'PATCH', url: `/studios/${studio.id}${suffix}`, headers, payload });

    const bothOff = await patch('', {
      payment: {
        enableCounterPayment: false,
        enableOnlinePayment: false,
        isRazorpayConfirmed: false,
      },
    });
    expect(bothOff.statusCode).toBe(400);
    expect(JSON.parse(bothOff.body).code).toBe('INVALID_PAYMENT_CONFIG');

    const unconfirmedOnline = await patch('', {
      payment: {
        enableCounterPayment: true,
        enableOnlinePayment: true,
        isRazorpayConfirmed: false,
      },
    });
    expect(unconfirmedOnline.statusCode).toBe(400);
    expect(JSON.parse(unconfirmedOnline.body).code).toBe('RAZORPAY_NOT_CONFIRMED');

    const settingsBothOff = await patch('/settings', {
      counterPaymentEnabled: false,
      onlinePaymentEnabled: false,
    });
    expect(settingsBothOff.statusCode).toBe(400);
    expect(JSON.parse(settingsBothOff.body).code).toBe('INVALID_PAYMENT_CONFIG');
  });

  it('preserves operator mode across Verify & Save, allows switching modes without re-entering secrets, and keeps existing orders working', async () => {
    const { ctx, studio, headers } = await seedOwnerStudio();

    // Verify & Save must confirm credentials without overriding Cash Only selection
    const okRes = await ctx.app.inject({
      method: 'POST',
      url: `/studios/${studio.id}/verify-razorpay`,
      headers,
      payload: { keyId: 'rzp_test_valid_1', keySecret: 'valid_secret_1234' },
    });
    expect(okRes.statusCode).toBe(200);
    const afterVerify = ctx.studios.find((s) => s.id === studio.id);
    expect(afterVerify?.payment?.isRazorpayConfirmed).toBe(true);
    expect(afterVerify?.payment?.enableCounterPayment).toBe(true);
    expect(afterVerify?.payment?.enableOnlinePayment).toBe(false);
    expect(afterVerify?.payment?.razorpayKeyId).toBe('rzp_test_valid_1');

    // Switch to Online Only without re-entering secret
    const onlineOnlyRes = await ctx.app.inject({
      method: 'PATCH',
      url: `/studios/${studio.id}`,
      headers,
      payload: {
        payment: {
          enableCounterPayment: false,
          enableOnlinePayment: true,
          isRazorpayConfirmed: true,
        },
      },
    });
    expect(onlineOnlyRes.statusCode).toBe(200);
    const pubOnline = JSON.parse(
      (await ctx.app.inject({ method: 'GET', url: `/public/studios/${studio.slug}` })).body
    );
    expect(pubOnline.payment).toEqual({
      enableCounterPayment: false,
      enableOnlinePayment: true,
      isRazorpayConfirmed: true,
    });

    // Re-verifying credentials while on Online Only preserves Online Only selection
    const reVerify = await ctx.app.inject({
      method: 'POST',
      url: `/studios/${studio.id}/verify-razorpay`,
      headers,
      payload: { keyId: 'rzp_test_valid_2', keySecret: 'valid_secret_5678' },
    });
    expect(reVerify.statusCode).toBe(200);
    const afterReVerify = ctx.studios.find((s) => s.id === studio.id);
    expect(afterReVerify?.payment?.enableCounterPayment).toBe(false);
    expect(afterReVerify?.payment?.enableOnlinePayment).toBe(true);
    expect(afterReVerify?.payment?.razorpayKeyId).toBe('rzp_test_valid_2');

    // Failed re-verification preserves valid credentials and Online Only mode
    const failRes = await ctx.app.inject({
      method: 'POST',
      url: `/studios/${studio.id}/verify-razorpay`,
      headers,
      payload: { keyId: 'rzp_test_bad', keySecret: 'short' },
    });
    expect(failRes.statusCode).toBe(400);
    const afterFail = ctx.studios.find((s) => s.id === studio.id);
    expect(afterFail?.payment?.razorpayKeyId).toBe('rzp_test_valid_2');
    expect(afterFail?.payment?.enableOnlinePayment).toBe(true);

    // Seed an order and initiate online payment while Online Only is enabled
    const sessionId = 'sess_mode_test_123456';
    const orderId = 'ord_mode_test_123456';
    ctx.orders.push({
      orderId,
      orderNumber: 'ORD-MODE-1',
      studioId: studio.id,
      sessionId,
      idempotencyKey: 'idem_mode_12345',
      items: [],
      totalSheets: 2,
      totalAmountMinor: 500,
      currency: 'INR',
      status: 'submitted',
      paidAmountMinor: 0,
      paymentStatus: 'UNPAID',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    const sessionToken = signSessionToken(
      { sessionId, studioId: studio.id, expiresAt: new Date(Date.now() + 3600000).toISOString() },
      'test-session-secret-at-least-32-chars-long!'
    );

    const postCust = (path: string, payload: object) =>
      ctx.app.inject({
        method: 'POST',
        url: `/public/studios/${studio.slug}/orders/${orderId}/${path}`,
        headers: { 'x-session-token': sessionToken },
        payload,
      });

    const initOk = await postCust('pay/initiate', { orderId, method: 'razorpay' });
    expect(initOk.statusCode).toBe(200);
    const initBody = JSON.parse(initOk.body);

    const cashOnlyRes = await ctx.app.inject({
      method: 'PATCH',
      url: `/studios/${studio.id}`,
      headers,
      payload: {
        payment: {
          enableCounterPayment: true,
          enableOnlinePayment: false,
          isRazorpayConfirmed: true,
        },
      },
    });
    expect(cashOnlyRes.statusCode).toBe(200);
    const afterCash = ctx.studios.find((s) => s.id === studio.id);
    expect(afterCash?.payment?.isRazorpayConfirmed).toBe(true);
    expect(afterCash?.payment?.razorpayKeyId).toBe('rzp_test_valid_2');

    const initBlocked = await postCust('pay/initiate', { orderId, method: 'razorpay' });
    expect(initBlocked.statusCode).toBe(403);
    expect(JSON.parse(initBlocked.body).code).toBe('ONLINE_PAYMENT_DISABLED');

    const verifyExisting = await postCust('pay/verify', {
      paymentId: initBody.paymentId,
      gatewayOrderId: initBody.gatewayOrderId,
      gatewayPaymentId: 'pay_rzp_mock_succ_mode',
      gatewaySignature: 'mock_valid_signature',
    });
    expect(verifyExisting.statusCode).toBe(200);
  });
});
