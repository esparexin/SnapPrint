import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { hashPassword } from '@snapprint/domain/server';
import { createTestApp } from './auth-test-helper.js';

describe('Counter Payment Dispatch & Fastify Parser Isolation', () => {
  const signWebhook = (body: string) =>
    crypto.createHmac('sha256', 'mock_webhook_secret').update(body).digest('hex');

  it('keeps partial counter payment PARTIALLY_PAID and auto-dispatches only once PAID', async () => {
    const ctx = await createTestApp();
    const now = new Date();
    const studioId = 'std_cash_iso_1';
    ctx.studios.push({
      id: studioId,
      slug: 'cash-iso',
      name: 'Cash Iso Studio',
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
    await ctx.db.collection('studio_printers').insertOne({
      id: 'prn_cash_bw',
      studioId,
      name: 'Counter Laser',
      driverName: 'Counter Laser Driver',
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
    ctx.orders.push({
      orderId: 'ord_cash_iso_123456',
      orderNumber: 'ORD-CASH-1',
      studioId,
      sessionId: 'sess_cash_12345678',
      idempotencyKey: 'idemp_cash_1234',
      customerName: 'Ravi',
      customerPhone: '9876543210',
      items: [
        {
          assetId: 'asset_cash_1',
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
      currency: 'INR',
      status: 'submitted',
      paidAmountMinor: 0,
      paymentStatus: 'UNPAID',
      createdAt: now,
      updatedAt: now,
    });
    ctx.users.push({
      id: 'usr_cash_iso',
      email: 'cashiso@example.com',
      name: 'Cash Operator',
      passwordHash: await hashPassword('Password123!'),
      status: 'active',
      createdAt: now,
      updatedAt: now,
    });
    ctx.memberships.push({
      userId: 'usr_cash_iso',
      studioId,
      role: 'studio_owner',
      status: 'active',
      createdAt: now,
    });

    const loginRes = await ctx.app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'cashiso@example.com', password: 'Password123!' },
    });
    const cookie = loginRes.cookies[0]!;
    const callCounter = (amountMinor: number) =>
      ctx.app.inject({
        method: 'POST',
        url: `/studios/${studioId}/orders/ord_cash_iso_123456/payments/counter`,
        cookies: { [cookie.name]: cookie.value },
        headers: { 'x-studio-id': studioId },
        payload: { method: 'counter_cash', amountMinor },
      });

    const partialRes = await callCounter(400);
    expect(partialRes.statusCode).toBe(200);
    expect(partialRes.json().order.paymentStatus).toBe('PARTIALLY_PAID');
    expect(
      await ctx.db.collection('print_jobs').find({ orderId: 'ord_cash_iso_123456' }).toArray()
    ).toHaveLength(0);

    const finalRes = await callCounter(600);
    expect(finalRes.statusCode).toBe(200);
    expect(finalRes.json().order.paymentStatus).toBe('PAID');
    expect(
      await ctx.db.collection('print_jobs').find({ orderId: 'ord_cash_iso_123456' }).toArray()
    ).toHaveLength(1);
  });

  it('isolates empty-body JSON parsing to /agent/* without affecting studio or webhook routes', async () => {
    const ctx = await createTestApp();
    const agentEmpty = await ctx.app.inject({
      method: 'POST',
      url: '/agent/enroll',
      headers: { 'content-type': 'application/json' },
      payload: '',
    });
    expect(agentEmpty.statusCode).toBe(400);
    expect(agentEmpty.json().code).toBe('VALIDATION_ERROR');

    const authEmpty = await ctx.app.inject({
      method: 'POST',
      url: '/auth/login',
      headers: { 'content-type': 'application/json' },
      payload: '',
    });
    expect(authEmpty.statusCode).toBe(400);
    expect(authEmpty.json().code).not.toBe('VALIDATION_ERROR');

    const rawWebhook = JSON.stringify({ id: 'evt_parser_iso', event: 'order.paid', payload: {} });
    const whRes = await ctx.app.inject({
      method: 'POST',
      url: '/webhooks/razorpay',
      headers: {
        'x-razorpay-signature': signWebhook(rawWebhook),
        'content-type': 'application/json',
      },
      payload: rawWebhook,
    });
    expect(whRes.statusCode).toBe(200);
    expect(whRes.json().received).toBe(true);
  });
});
