import { describe, expect, it } from 'vitest';
import { createTestApp } from './auth-test-helper.js';
import { updatePaymentStatus } from './repositories/payment.repository.js';
import { signSessionToken } from './session-token.js';

const SECRET = 'test-session-secret-at-least-32-chars-long!';

describe('P0 Customer Session & Payment Ownership Security', () => {
  async function seedFixture() {
    const ctx = await createTestApp();
    const now = new Date();
    const studio = {
      id: 'std_sec_1',
      slug: 'sec-studio',
      name: 'Sec Studio',
      status: 'active' as const,
      settings: {
        currency: 'INR',
        maxActivePrinters: 2,
        autoApproveOrders: false,
        paymentPolicy: 'payment_required' as const,
        onlinePaymentEnabled: true,
        counterPaymentEnabled: true,
      },
      createdAt: now,
      updatedAt: now,
    };
    ctx.studios.push(studio);
    await ctx.db.collection('subscriptions').insertOne({
      studioId: studio.id,
      plan: 'quarterly',
      status: 'active',
      startsAt: now,
      expiresAt: new Date(Date.now() + 86400000 * 30),
      updatedAt: now,
    });
    await ctx.db.collection('agent_devices').insertOne({
      deviceId: 'dev_sec_1',
      studioId: studio.id,
      hostname: 'POS',
      osPlatform: 'win32',
      agentVersion: '1.0.0',
      deviceToken: 'dvt_sec_1',
      status: 'active',
      lastHeartbeatAt: now,
      createdAt: now,
    });
    await ctx.db.collection('studio_printers').insertOne({
      id: 'prn_sec_bw',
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

    const ownerSessionId = 'sess_owner_sec_123456';
    const attackerSessionId = 'sess_attacker_sec_999';
    const order = {
      orderId: 'ord_sec_owner_123456',
      orderNumber: 'ORD-SEC-01',
      studioId: studio.id,
      sessionId: ownerSessionId,
      idempotencyKey: 'idemp_sec_1',
      customerName: 'Owner Customer',
      customerPhone: '9876543210',
      items: [],
      totalSheets: 2,
      totalAmountMinor: 500,
      currency: 'INR' as const,
      status: 'submitted' as const,
      paidAmountMinor: 0,
      paymentStatus: 'UNPAID' as const,
      createdAt: now,
      updatedAt: now,
    };
    ctx.orders.push(order);

    const sign = (sid: string, stId = studio.id, ttlMs = 3600000) =>
      signSessionToken(
        { sessionId: sid, studioId: stId, expiresAt: new Date(Date.now() + ttlMs).toISOString() },
        SECRET
      );

    return {
      ctx,
      studio,
      order,
      ownerToken: sign(ownerSessionId),
      attackerToken: sign(attackerSessionId),
      crossStudioToken: sign(ownerSessionId, 'std_other_studio'),
      expiredToken: sign(ownerSessionId, studio.id, -60000),
    };
  }

  it('rejects unsigned raw session IDs, expired tokens, and cross-studio tokens', async () => {
    const { ctx, studio, order, crossStudioToken, expiredToken } = await seedFixture();

    for (const badToken of [order.sessionId, 'tampered.token', crossStudioToken, expiredToken]) {
      const initRes = await ctx.app.inject({
        method: 'POST',
        url: `/public/studios/${studio.slug}/orders/${order.orderId}/pay/initiate`,
        headers: { 'x-session-token': badToken },
        payload: { orderId: order.orderId, method: 'razorpay' },
      });
      expect(initRes.statusCode).toBe(401);
      expect(initRes.json().code).toBe('INVALID_SESSION_TOKEN');

      const histRes = await ctx.app.inject({
        method: 'GET',
        url: `/public/studios/${studio.slug}/orders/${order.orderId}/payments`,
        headers: { 'x-session-token': badToken },
      });
      expect(histRes.statusCode).toBe(401);
      expect(histRes.json().code).toBe('INVALID_SESSION_TOKEN');
    }
  });

  it('blocks cross-session payment verification and gatewayOrderId tampering', async () => {
    const { ctx, studio, order, ownerToken, attackerToken } = await seedFixture();

    const initRes = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${studio.slug}/orders/${order.orderId}/pay/initiate`,
      headers: { authorization: `Bearer ${ownerToken}` },
      payload: { orderId: order.orderId, method: 'razorpay' },
    });
    expect(initRes.statusCode).toBe(200);
    const { paymentId, gatewayOrderId } = initRes.json();

    const stolenVerify = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${studio.slug}/orders/${order.orderId}/pay/verify`,
      headers: { 'x-session-token': attackerToken },
      payload: {
        paymentId,
        gatewayOrderId,
        gatewayPaymentId: 'pay_rzp_mock_1',
        gatewaySignature: 'mock_valid_signature',
      },
    });
    expect(stolenVerify.statusCode).toBe(404);
    expect(stolenVerify.json().code).toBe('PAYMENT_NOT_FOUND');

    const mismatchVerify = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${studio.slug}/orders/${order.orderId}/pay/verify`,
      headers: { 'x-session-token': ownerToken },
      payload: {
        paymentId,
        gatewayOrderId: 'order_other_gateway',
        gatewayPaymentId: 'pay_rzp_mock_1',
        gatewaySignature: 'mock_valid_signature',
      },
    });
    expect(mismatchVerify.statusCode).toBe(400);
    expect(mismatchVerify.json().code).toBe('GATEWAY_ORDER_MISMATCH');
  });

  it('prevents downgrading SUCCEEDED payment to FAILED and rejects REFUNDED verification', async () => {
    const { ctx, studio, order, ownerToken } = await seedFixture();
    const paymentId = 'pay_sec_succ_12345678';
    const nowIso = new Date().toISOString();

    await ctx.db.collection('payments').insertOne({
      paymentId,
      orderId: order.orderId,
      studioId: studio.id,
      sessionId: order.sessionId,
      method: 'razorpay',
      amountMinor: 500,
      currency: 'INR',
      status: 'SUCCEEDED',
      gatewayOrderId: 'order_rzp_sec_1',
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const downgrade = await updatePaymentStatus(ctx.db, studio.id, paymentId, 'FAILED', {
      gatewayPaymentId: 'pay_bad',
    });
    expect(downgrade).toBeNull();

    const idempotentVerify = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${studio.slug}/orders/${order.orderId}/pay/verify`,
      headers: { 'x-session-token': ownerToken },
      payload: {
        paymentId,
        gatewayOrderId: 'order_rzp_sec_1',
        gatewayPaymentId: 'pay_rzp_mock_1',
        gatewaySignature: 'mock_valid_signature',
      },
    });
    expect(idempotentVerify.statusCode).toBe(200);
    expect(idempotentVerify.json().status).toBe('SUCCEEDED');

    await ctx.db
      .collection('payments')
      .updateOne({ studioId: studio.id, paymentId }, { $set: { status: 'REFUNDED' } });
    const refundedVerify = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${studio.slug}/orders/${order.orderId}/pay/verify`,
      headers: { 'x-session-token': ownerToken },
      payload: {
        paymentId,
        gatewayOrderId: 'order_rzp_sec_1',
        gatewayPaymentId: 'pay_rzp_mock_1',
        gatewaySignature: 'mock_valid_signature',
      },
    });
    expect(refundedVerify.statusCode).toBe(409);
    expect(refundedVerify.json().code).toBe('PAYMENT_STATE_CONFLICT');
  });
});
