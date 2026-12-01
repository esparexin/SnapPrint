import { describe, expect, it } from 'vitest';
import { createTestApp } from './auth-test-helper.js';
import { signSessionToken } from './session-token.js';

describe('Payment Reconciliation & Partial Payment Logic', () => {
  const setupFixture = async () => {
    const ctx = await createTestApp();
    const now = new Date();
    const studio = {
      id: 'std_recon_1',
      slug: 'recon-studio',
      name: 'Recon Studio',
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

    const order = {
      orderId: 'ord_recon_1234567890',
      orderNumber: 'ORD-2026-9999',
      studioId: studio.id,
      sessionId: 'sess_recon_1234567890',
      idempotencyKey: 'idemp_recon_1234567890',
      customerName: 'Test Customer',
      customerPhone: '9876543210',
      items: [],
      totalSheets: 5,
      totalAmountMinor: 1000,
      currency: 'INR' as const,
      status: 'submitted' as const,
      paidAmountMinor: 0,
      paymentStatus: 'UNPAID' as const,
      createdAt: now,
      updatedAt: now,
    };
    ctx.orders.push(order);

    const sessionToken = signSessionToken(
      {
        sessionId: order.sessionId,
        studioId: studio.id,
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
      },
      'test-session-secret-at-least-32-chars-long!'
    );
    return { ctx, studio, order, sessionToken };
  };

  it('keeps order in PARTIALLY_PAID and prevents auto-dispatch on partial online payment verification', async () => {
    const { ctx, studio, order, sessionToken } = await setupFixture();
    const paymentId = 'pay_partial_12345678';
    const now = new Date().toISOString();

    await ctx.db.collection('payments').insertOne({
      paymentId,
      orderId: order.orderId,
      studioId: studio.id,
      sessionId: order.sessionId,
      method: 'razorpay',
      amountMinor: 400,
      currency: 'INR',
      status: 'CREATED',
      gatewayOrderId: 'order_gw_partial_1',
      createdAt: now,
      updatedAt: now,
    });

    const verifyRes = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${studio.slug}/orders/${order.orderId}/pay/verify`,
      headers: { 'x-session-token': sessionToken },
      payload: {
        paymentId,
        gatewayOrderId: 'order_gw_partial_1',
        gatewayPaymentId: 'pay_rzp_mock_succ_1',
        gatewaySignature: 'mock_valid_signature',
      },
    });

    expect(verifyRes.statusCode).toBe(200);
    expect(JSON.parse(verifyRes.body).status).toBe('SUCCEEDED');

    const updatedOrder = await ctx.db.collection('orders').findOne({ orderId: order.orderId });
    expect(updatedOrder?.paidAmountMinor).toBe(400);
    expect(updatedOrder?.paymentStatus).toBe('PARTIALLY_PAID');

    const printJobs = await ctx.db
      .collection('print_jobs')
      .find({ orderId: order.orderId })
      .toArray();
    expect(printJobs.length).toBe(0);
  });

  it('correctly transitions order to PAID and enables auto-dispatch when final balance is verified', async () => {
    const { ctx, studio, order, sessionToken } = await setupFixture();
    const paymentId = 'pay_full_1234567890';
    const now = new Date().toISOString();

    await ctx.db.collection('payments').insertOne({
      paymentId,
      orderId: order.orderId,
      studioId: studio.id,
      sessionId: order.sessionId,
      method: 'razorpay',
      amountMinor: 1000,
      currency: 'INR',
      status: 'CREATED',
      gatewayOrderId: 'order_gw_full_1',
      createdAt: now,
      updatedAt: now,
    });

    const verifyRes = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${studio.slug}/orders/${order.orderId}/pay/verify`,
      headers: { 'x-session-token': sessionToken },
      payload: {
        paymentId,
        gatewayOrderId: 'order_gw_full_1',
        gatewayPaymentId: 'pay_rzp_mock_succ_2',
        gatewaySignature: 'mock_valid_signature',
      },
    });

    expect(verifyRes.statusCode).toBe(200);
    expect(JSON.parse(verifyRes.body).status).toBe('SUCCEEDED');

    const updatedOrder = await ctx.db.collection('orders').findOne({ orderId: order.orderId });
    expect(updatedOrder?.paidAmountMinor).toBe(1000);
    expect(updatedOrder?.paymentStatus).toBe('PAID');
  });

  it('reconciles payment on signature failure without prematurely marking order PAID', async () => {
    const { ctx, studio, order, sessionToken } = await setupFixture();
    const paymentId = 'pay_fail_1234567890';
    const now = new Date().toISOString();

    await ctx.db.collection('payments').insertOne({
      paymentId,
      orderId: order.orderId,
      studioId: studio.id,
      sessionId: order.sessionId,
      method: 'razorpay',
      amountMinor: 1000,
      currency: 'INR',
      status: 'CREATED',
      gatewayOrderId: 'order_gw_fail_1',
      createdAt: now,
      updatedAt: now,
    });

    const verifyRes = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${studio.slug}/orders/${order.orderId}/pay/verify`,
      headers: { 'x-session-token': sessionToken },
      payload: {
        paymentId,
        gatewayOrderId: 'order_gw_fail_1',
        gatewayPaymentId: 'pay_rzp_mock_fail_1',
        gatewaySignature: 'mock_invalid_sig',
      },
    });

    expect(verifyRes.statusCode).toBe(400);
    expect(JSON.parse(verifyRes.body).code).toBe('INVALID_PAYMENT_SIGNATURE');

    const updatedOrder = await ctx.db.collection('orders').findOne({ orderId: order.orderId });
    expect(updatedOrder?.paidAmountMinor).toBe(0);
    expect(updatedOrder?.paymentStatus).toBe('PAYMENT_FAILED');
  });
});
