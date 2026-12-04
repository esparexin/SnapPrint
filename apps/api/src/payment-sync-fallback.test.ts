import { describe, expect, it } from 'vitest';
import fastify from 'fastify';
import fastifyCookie from '@fastify/cookie';
import { signSessionToken } from './session-token.js';
import { loadConfig } from './config.js';
import { createMockDb } from './mock-db.js';
import { orderRoutes } from './order-routes.js';
import { operatorPaymentRoutes } from './payment-routes-operator.js';
import type { PaymentGatewayService } from './payment/gateway-service.js';
import { tenantPlugin } from './plugins/tenant.js';

describe('Webhook-free Razorpay Payment Sync Fallback Routes', () => {
  const config = loadConfig({ NODE_ENV: 'test' });

  function createCapturingGateway(): PaymentGatewayService {
    return {
      getKeyId: () => 'rzp_test_sync',
      createGatewayOrder: async (p) => ({
        gatewayOrderId: 'order_gw_sync_1',
        amountMinor: p.amountMinor,
        currency: p.currency,
      }),
      verifyPaymentSignature: () => true,
      verifyWebhookSignature: () => false,
      refundPayment: async (p) => ({
        refundId: 'rfnd_1',
        paymentId: p.paymentId,
        amountMinor: p.amountMinor,
        status: 'processed',
      }),
      fetchGatewayOrderPayments: async () => ({
        captured: true,
        gatewayPaymentId: 'pay_captured_fallback_1',
        capturedAt: new Date().toISOString(),
      }),
    };
  }

  async function seedOrderAndSession(orderId: string, gatewayOrderId: string) {
    const mock = createMockDb();
    const { db } = mock;
    const now = new Date();
    mock.studios.push({
      id: 'std_sync',
      slug: 'sync-shop',
      name: 'Sync Shop',
      status: 'active',
      settings: { currency: 'INR', autoApproveOrders: false, paymentPolicy: 'payment_required' },
      createdAt: now,
      updatedAt: now,
    } as never);
    mock.users.push({
      id: 'usr_sync',
      name: 'Owner',
      email: 'owner@sync.test',
      passwordHash: 'hash',
      status: 'active',
      createdAt: now,
      updatedAt: now,
    });
    mock.memberships.push({
      userId: 'usr_sync',
      studioId: 'std_sync',
      role: 'studio_owner',
      status: 'active',
      createdAt: now,
      updatedAt: now,
    } as never);
    mock.sessions.push({
      sessionId: 'a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3',
      userId: 'usr_sync',
      status: 'active',
      expiresAt: new Date(Date.now() + 3600_000),
      lastActiveAt: now,
      createdAt: now,
    } as never);

    await db.collection('orders').insertOne({
      orderId,
      orderNumber: 'ORD-SYNC01',
      studioId: 'std_sync',
      sessionId: 'sess_sync_1234567890',
      idempotencyKey: `idem_${orderId}`,
      items: [
        {
          assetId: 'ast_sync_1234567890',
          filename: 'Doc.pdf',
          pageCount: 2,
          colorMode: 'black_and_white',
          paperSize: 'A4',
          sides: 'single_sided',
          copies: 1,
          sheetsCount: 2,
          unitRateMinor: 200,
          subtotalMinor: 400,
        },
      ],
      totalSheets: 2,
      totalAmountMinor: 400,
      currency: 'INR',
      status: 'submitted',
      paidAmountMinor: 0,
      paymentStatus: 'UNPAID',
      events: [],
      createdAt: now,
      updatedAt: now,
    });

    await db.collection('payments').insertOne({
      paymentId: `pay_1234_${orderId}`,
      orderId,
      studioId: 'std_sync',
      sessionId: 'sess_sync_1234567890',
      method: 'razorpay',
      amountMinor: 400,
      currency: 'INR',
      status: 'CREATED',
      gatewayOrderId,
      createdAt: now,
      updatedAt: now,
    });

    await db.collection('studio_printers').insertOne({
      id: 'prn_sync_1',
      studioId: 'std_sync',
      deviceId: 'dev_sync_1',
      name: 'Canon LBP2900',
      driverName: 'Canon',
      role: 'primary',
      isColorSupported: false,
      supportedPaperSizes: ['A4'],
      duplexSupport: 'unsupported',
      supportedDuplexSizes: [],
      capabilityProvenance: 'driver_query',
      status: 'online',
      isEnabled: true,
      isDefaultOsPrinter: true,
      lastSeenAt: now,
      createdAt: now,
      updatedAt: now,
    });

    return mock;
  }

  it('reconciles captured Razorpay order via customer GET status poll and attaches printJobSummary', async () => {
    const mock = await seedOrderAndSession('ord_sync_cust_000001', 'order_gw_cust_1');
    const app = fastify();
    await app.register(fastifyCookie, { secret: config.cookieSecret });
    await app.register(tenantPlugin);
    await app.register(orderRoutes, { db: mock.db, config, gateway: createCapturingGateway() });

    const token = signSessionToken(
      {
        sessionId: 'sess_sync_1234567890',
        studioId: 'std_sync',
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      },
      config.sessionSecret
    );
    const res = await app.inject({
      method: 'GET',
      url: '/public/studios/sync-shop/sessions/sess_sync_1234567890/orders/ord_sync_cust_000001',
      headers: { authorization: `Bearer ${token}` },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.paymentStatus).toBe('PAID');
    expect(body.paidAmountMinor).toBe(400);
    expect(body.status).toBe('processing');
    expect(body.printJobSummary).toMatchObject({ totalJobs: 1, pendingCount: 1 });
  });

  it('reconciles captured Razorpay order via operator POST payments/sync', async () => {
    const mock = await seedOrderAndSession('ord_sync_oper_000001', 'order_gw_oper_1');
    const app = fastify();
    await app.register(fastifyCookie, { secret: config.cookieSecret });
    await app.register(tenantPlugin);
    await app.register(operatorPaymentRoutes, {
      db: mock.db,
      config,
      gateway: createCapturingGateway(),
    });

    const res = await app.inject({
      method: 'POST',
      url: '/studios/std_sync/orders/ord_sync_oper_000001/payments/sync',
      cookies: { snapprint_op: '123' },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.synced).toBe(true);
    expect(body.order.paymentStatus).toBe('PAID');
    expect(body.order.status).toBe('processing');
  });
});
