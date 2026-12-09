import { describe, expect, it, vi } from 'vitest';
import { createWorkflowSampleOrder, seedWorkflowEnv } from './workflow-test-helper.js';

describe('Strict Payment-Before-Print, Legacy Safety & Duplicate Prevention', () => {
  it('supports Shop UPI counter confirmation -> PAID + dispatch and blocks concurrent duplicate counter calls', async () => {
    const { ctx, studioId, slug, sessionId, assetId, cookies, token } = await seedWorkflowEnv();
    const ord = await createWorkflowSampleOrder(ctx, slug, sessionId, token, assetId, 'idem_upi_1');
    const url = `/studios/${studioId}/orders/${ord.orderId}/payments/counter`;
    const payload = { method: 'counter_upi', amountMinor: ord.totalAmountMinor };

    const [res1, res2] = await Promise.all([
      ctx.app.inject({
        method: 'POST',
        url,
        cookies,
        headers: { 'x-studio-id': studioId },
        payload,
      }),
      ctx.app.inject({
        method: 'POST',
        url,
        cookies,
        headers: { 'x-studio-id': studioId },
        payload,
      }),
    ]);
    expect([res1.statusCode, res2.statusCode].sort()[0]).toBe(200);
    expect([400, 409]).toContain([res1.statusCode, res2.statusCode].sort()[1]);

    const payments = await ctx.db
      .collection('payments')
      .find({ orderId: ord.orderId, status: 'SUCCEEDED' })
      .toArray();
    expect(payments).toHaveLength(1);
    expect(payments[0]?.method).toBe('counter_upi');
    expect(
      await ctx.db.collection('print_jobs').find({ orderId: ord.orderId }).toArray()
    ).toHaveLength(1);
    const updatedOrder = await ctx.db.collection('orders').findOne({ orderId: ord.orderId });
    expect(updatedOrder?.paymentStatus).toBe('PAID');
    expect(updatedOrder?.status).toBe('processing');
  });

  it('reconciles captured online payment before counter collection and cancels uncaptured attempts on cash receipt', async () => {
    const { ctx, studioId, slug, sessionId, assetId, cookies, token } = await seedWorkflowEnv();
    ctx.gateway.fetchGatewayOrderPayments = vi.fn().mockResolvedValueOnce({
      captured: true,
      gatewayPaymentId: 'pay_rzp_captured_1',
      capturedAt: new Date().toISOString(),
    });

    const ordCaptured = await createWorkflowSampleOrder(
      ctx,
      slug,
      sessionId,
      token,
      assetId,
      'idem_rzp_cap_1'
    );
    await ctx.db.collection('payments').insertOne({
      paymentId: 'pay_rzp_pending_1234',
      orderId: ordCaptured.orderId,
      studioId,
      sessionId,
      method: 'razorpay',
      amountMinor: ordCaptured.totalAmountMinor,
      currency: 'INR',
      status: 'CREATED',
      gatewayOrderId: 'order_rzp_cap_1',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const dupRes = await ctx.app.inject({
      method: 'POST',
      url: `/studios/${studioId}/orders/${ordCaptured.orderId}/payments/counter`,
      cookies,
      headers: { 'x-studio-id': studioId },
      payload: { method: 'counter_cash', amountMinor: ordCaptured.totalAmountMinor },
    });
    expect(dupRes.statusCode).toBe(409);
    expect(dupRes.json().code).toBe('ORDER_ALREADY_PAID');
    expect(
      await ctx.db.collection('payments').find({ orderId: ordCaptured.orderId }).toArray()
    ).toHaveLength(1);
    expect(
      await ctx.db.collection('print_jobs').find({ orderId: ordCaptured.orderId }).toArray()
    ).toHaveLength(1);

    ctx.gateway.fetchGatewayOrderPayments = vi.fn().mockResolvedValueOnce({ captured: false });
    const ordAbnd = await createWorkflowSampleOrder(
      ctx,
      slug,
      sessionId,
      token,
      assetId,
      'idem_rzp_abnd_1'
    );
    await ctx.db.collection('payments').insertOne({
      paymentId: 'pay_rzp_abandoned_1',
      orderId: ordAbnd.orderId,
      studioId,
      sessionId,
      method: 'razorpay',
      amountMinor: ordAbnd.totalAmountMinor,
      currency: 'INR',
      status: 'CREATED',
      gatewayOrderId: 'order_rzp_abnd_1',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const cashRes = await ctx.app.inject({
      method: 'POST',
      url: `/studios/${studioId}/orders/${ordAbnd.orderId}/payments/counter`,
      cookies,
      headers: { 'x-studio-id': studioId },
      payload: { method: 'counter_cash', amountMinor: ordAbnd.totalAmountMinor },
    });
    expect(cashRes.statusCode).toBe(200);
    expect(cashRes.json().order.paymentStatus).toBe('PAID');
    const stale = await ctx.db.collection('payments').findOne({ paymentId: 'pay_rzp_abandoned_1' });
    expect(stale?.status).toBe('CANCELLED');
  });

  it('collects payment for legacy ready and already-printed processing orders without duplicate printing', async () => {
    const { ctx, studioId, slug, sessionId, assetId, cookies, token } = await seedWorkflowEnv();
    const readyOrd = await createWorkflowSampleOrder(
      ctx,
      slug,
      sessionId,
      token,
      assetId,
      'idem_leg_ready_1'
    );
    await ctx.db
      .collection('orders')
      .updateOne({ orderId: readyOrd.orderId }, { $set: { status: 'ready' } });

    const readyPay = await ctx.app.inject({
      method: 'POST',
      url: `/studios/${studioId}/orders/${readyOrd.orderId}/payments/counter`,
      cookies,
      headers: { 'x-studio-id': studioId },
      payload: { method: 'counter_cash', amountMinor: readyOrd.totalAmountMinor },
    });
    expect(readyPay.statusCode).toBe(200);
    expect(readyPay.json().order.paymentStatus).toBe('PAID');
    expect(readyPay.json().order.status).toBe('ready');
    expect(
      await ctx.db.collection('print_jobs').find({ orderId: readyOrd.orderId }).toArray()
    ).toHaveLength(0);

    const procOrd = await createWorkflowSampleOrder(
      ctx,
      slug,
      sessionId,
      token,
      assetId,
      'idem_leg_proc_1'
    );
    await ctx.db.collection('orders').updateOne(
      { orderId: procOrd.orderId },
      {
        $set: {
          status: 'processing',
          events: [
            {
              eventId: 'evt_legacy_ov',
              fromStatus: 'submitted',
              toStatus: 'processing',
              timestamp: new Date().toISOString(),
              action: 'unpaid_print_override',
            },
          ],
        },
      }
    );

    const procPay = await ctx.app.inject({
      method: 'POST',
      url: `/studios/${studioId}/orders/${procOrd.orderId}/payments/counter`,
      cookies,
      headers: { 'x-studio-id': studioId },
      payload: { method: 'counter_upi', amountMinor: procOrd.totalAmountMinor },
    });
    expect(procPay.statusCode).toBe(200);
    expect(procPay.json().order.paymentStatus).toBe('PAID');
    expect(
      await ctx.db.collection('print_jobs').find({ orderId: procOrd.orderId }).toArray()
    ).toHaveLength(0);
  });
});
