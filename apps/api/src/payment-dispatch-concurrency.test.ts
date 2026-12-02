import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createTestApp } from './auth-test-helper.js';
import {
  autoDispatchOrderPrintJobs,
  resetFailedPrintJobsForOrder,
} from './repositories/printer.repository.js';
import { signSessionToken } from './session-token.js';

describe('Payment Reconciliation, Dispatch Idempotency & Parser Isolation', () => {
  const webhookSecret = 'mock_webhook_secret';
  const sign = (body: string) =>
    crypto.createHmac('sha256', webhookSecret).update(body).digest('hex');

  const seedEnv = async (withPrinter = true) => {
    const ctx = await createTestApp();
    const now = new Date();
    const studioId = 'std_phase1_race';
    const slug = 'phase1-race';
    ctx.studios.push({
      id: studioId,
      slug,
      name: 'Phase 1 Race Studio',
      status: 'active',
      settings: {
        currency: 'INR',
        maxActivePrinters: 2,
        autoApproveOrders: false,
        paymentPolicy: 'payment_required',
        onlinePaymentEnabled: true,
        counterPaymentEnabled: true,
      },
      createdAt: now,
      updatedAt: now,
    });
    await ctx.db.collection('subscriptions').insertOne({
      studioId,
      plan: 'quarterly',
      status: 'active',
      startsAt: now,
      expiresAt: new Date(Date.now() + 86400_000),
      updatedAt: now,
    });
    if (withPrinter) {
      await ctx.db.collection('studio_printers').insertOne({
        id: 'prn_race_bw',
        studioId,
        name: 'Race Laser',
        driverName: 'Race Laser Driver',
        role: 'active_bw',
        isColorSupported: false,
        supportedPaperSizes: ['A4'],
        duplexSupport: 'supported',
        supportedDuplexSizes: ['A4'],
        capabilityProvenance: 'verified',
        status: 'online',
        isDefaultOsPrinter: true,
        lastSeenAt: now,
        createdAt: now,
        updatedAt: now,
      });
    }
    const order = {
      orderId: 'ord_phase1_race_1',
      orderNumber: 'ORD-P1-001',
      studioId,
      sessionId: 'sess_phase1_race_1',
      idempotencyKey: 'idemp_phase1_race_1',
      customerName: 'Asha',
      customerPhone: '9876543210',
      items: [
        {
          assetId: 'asset_p1_1',
          filename: 'doc.pdf',
          paperSize: 'A4',
          colorMode: 'black_and_white',
          sides: 'single_sided',
          orientation: 'portrait',
          scaling: 'fit_to_page',
          pageSelection: 'all',
          copies: 1,
          documentPageCount: 2,
          selectedPagesCount: 2,
          sheetsCount: 2,
          unitPriceMinor: 500,
          subtotalMinor: 1000,
        },
      ],
      totalSheets: 2,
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
        studioId,
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      },
      'test-session-secret-at-least-32-chars-long!'
    );
    return { ctx, studioId, slug, order, sessionToken };
  };

  it('prevents duplicate print_jobs when pay/verify and webhook capture race concurrently', async () => {
    const { ctx, studioId, slug, order, sessionToken } = await seedEnv();
    const now = new Date();
    await ctx.db.collection('payments').insertOne({
      paymentId: 'pay_race_12345678',
      orderId: order.orderId,
      studioId,
      sessionId: order.sessionId,
      method: 'razorpay',
      amountMinor: 1000,
      currency: 'INR',
      status: 'CREATED',
      gatewayOrderId: 'order_rzp_race_1234',
      createdAt: now,
      updatedAt: now,
    });
    const rawWebhook = JSON.stringify({
      id: 'evt_race_1',
      event: 'payment.captured',
      created_at: 1700000100,
      payload: {
        payment: {
          entity: { id: 'pay_rzp_race_1', order_id: 'order_rzp_race_1234', amount: 1000 },
        },
      },
    });
    const [verifyRes, whRes] = await Promise.all([
      ctx.app.inject({
        method: 'POST',
        url: `/public/studios/${slug}/orders/${order.orderId}/pay/verify`,
        headers: { 'x-session-token': sessionToken },
        payload: {
          paymentId: 'pay_race_12345678',
          gatewayOrderId: 'order_rzp_race_1234',
          gatewayPaymentId: 'pay_rzp_race_1',
          gatewaySignature: 'mock_valid_signature',
        },
      }),
      ctx.app.inject({
        method: 'POST',
        url: '/webhooks/razorpay',
        headers: { 'x-razorpay-signature': sign(rawWebhook), 'content-type': 'application/json' },
        payload: rawWebhook,
      }),
    ]);
    expect(verifyRes.statusCode).toBe(200);
    expect(whRes.statusCode).toBe(200);
    const jobs = await ctx.db.collection('print_jobs').find({ orderId: order.orderId }).toArray();
    expect(jobs).toHaveLength(1);
    const updatedOrder = await ctx.db.collection('orders').findOne({ orderId: order.orderId });
    expect(updatedOrder?.paymentStatus).toBe('PAID');
    expect(updatedOrder?.jobsDispatchedAt).toBeInstanceOf(Date);
  });

  it('handles concurrent autoDispatchOrderPrintJobs and duplicate webhooks idempotently', async () => {
    const { ctx, studioId, order } = await seedEnv();
    await ctx.db
      .collection('orders')
      .updateOne({ orderId: order.orderId }, { $set: { paymentStatus: 'PAID' } });
    const results = await Promise.all(
      Array.from({ length: 5 }, () => autoDispatchOrderPrintJobs(ctx.db, studioId, order.orderId))
    );
    expect(results.every((r) => r.length === 1)).toBe(true);
    expect(
      await ctx.db.collection('print_jobs').find({ orderId: order.orderId }).toArray()
    ).toHaveLength(1);

    const rawWebhook = JSON.stringify({
      id: 'evt_concurrent_dup_1',
      event: 'payment.captured',
      payload: { payment: { entity: { id: 'pay_x', order_id: 'missing_gw', amount: 1000 } } },
    });
    const [r1, r2] = await Promise.all([
      ctx.app.inject({
        method: 'POST',
        url: '/webhooks/razorpay',
        headers: { 'x-razorpay-signature': sign(rawWebhook), 'content-type': 'application/json' },
        payload: rawWebhook,
      }),
      ctx.app.inject({
        method: 'POST',
        url: '/webhooks/razorpay',
        headers: { 'x-razorpay-signature': sign(rawWebhook), 'content-type': 'application/json' },
        payload: rawWebhook,
      }),
    ]);
    expect(r1.statusCode).toBe(200);
    expect(r2.statusCode).toBe(200);
    expect([r1.json().duplicate, r2.json().duplicate].filter(Boolean)).toHaveLength(1);
  });

  it('preserves failed-job retry recovery and releases claim when no printer is eligible', async () => {
    const { ctx, studioId, order } = await seedEnv();
    await ctx.db
      .collection('orders')
      .updateOne({ orderId: order.orderId }, { $set: { paymentStatus: 'PAID' } });
    const jobs = await autoDispatchOrderPrintJobs(ctx.db, studioId, order.orderId);
    expect(jobs).toHaveLength(1);

    await ctx.db
      .collection('print_jobs')
      .updateOne({ jobId: jobs[0]!.jobId }, { $set: { status: 'failed' } });
    const retried = await resetFailedPrintJobsForOrder(ctx.db, studioId, order.orderId);
    expect(retried.resetCount).toBe(1);
    expect(retried.jobs[0]?.status).toBe('pending');

    const noPrn = await seedEnv(false);
    await noPrn.ctx.db
      .collection('orders')
      .updateOne({ orderId: noPrn.order.orderId }, { $set: { paymentStatus: 'PAID' } });
    expect(
      await autoDispatchOrderPrintJobs(noPrn.ctx.db, noPrn.studioId, noPrn.order.orderId)
    ).toEqual([]);
    const afterEmpty = await noPrn.ctx.db
      .collection('orders')
      .findOne({ orderId: noPrn.order.orderId });
    expect(afterEmpty?.jobsDispatchedAt).toBeUndefined();
  });
});
