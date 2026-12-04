import { describe, expect, it } from 'vitest';
import fastify from 'fastify';
import fastifyCookie from '@fastify/cookie';
import { createMockDb } from './mock-db.js';
import { printerRoutes } from './printer-routes.js';
import { tenantPlugin } from './plugins/tenant.js';
import { operatorEventsRoutes } from './operator-events-routes.js';
import { emitStudioEvent } from './studio-events.js';

describe('Print Queue, Agent Self-Unbind & Studio Events Routes', () => {
  async function setupApp() {
    const mock = createMockDb();
    const { db } = mock;
    const now = new Date();
    mock.studios.push({
      id: 'std_q',
      slug: 'q-shop',
      name: 'Q Shop',
      status: 'active',
      settings: { currency: 'INR', autoApproveOrders: false, paymentPolicy: 'payment_required' },
      createdAt: now,
      updatedAt: now,
    } as never);
    mock.users.push({
      id: 'usr_q',
      name: 'Owner',
      email: 'owner@q.test',
      passwordHash: 'hash',
      status: 'active',
      createdAt: now,
      updatedAt: now,
    });
    mock.memberships.push({
      userId: 'usr_q',
      studioId: 'std_q',
      role: 'studio_owner',
      status: 'active',
      createdAt: now,
      updatedAt: now,
    } as never);
    mock.sessions.push({
      sessionId: 'a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3', // sha256('123')
      userId: 'usr_q',
      status: 'active',
      expiresAt: new Date(Date.now() + 3600_000),
      lastActiveAt: now,
      createdAt: now,
    } as never);

    await db.collection('agent_devices').insertOne({
      deviceId: 'dev_q1',
      studioId: 'std_q',
      hostname: 'Counter-PC-01',
      osPlatform: 'win32',
      agentVersion: '0.2.4',
      deviceToken: 'dvt_valid_q1',
      status: 'active',
      lastHeartbeatAt: now,
      createdAt: now,
    });

    const app = fastify();
    await app.register(fastifyCookie, { secret: 'test-cookie-secret-32-chars-minimum!' });
    await app.register(tenantPlugin);
    await app.register(printerRoutes, { db });
    await app.register(operatorEventsRoutes, { db });
    return { app, db };
  }

  it('serves /agent/queue read-only and /studios/:studioId/jobs paginated', async () => {
    const { app, db } = await setupApp();
    const now = new Date();
    await db.collection('orders').insertOne({
      orderId: 'ord_route_q_000001',
      orderNumber: 'ORD-Q100',
      studioId: 'std_q',
      sessionId: 'sess_c1',
      idempotencyKey: 'idem_r1',
      customerName: 'Priya',
      items: [{ assetId: 'ast_r1', filename: 'Chart.png' }],
      totalSheets: 1,
      totalAmountMinor: 500,
      currency: 'INR',
      status: 'processing',
      paymentStatus: 'PAID',
      paidAmountMinor: 500,
      createdAt: now,
      updatedAt: now,
    });
    await db.collection('print_jobs').insertOne({
      jobId: 'job_route_q1',
      studioId: 'std_q',
      orderId: 'ord_route_q_000001',
      itemId: 'item_1',
      assetId: 'ast_r1',
      targetPrinterId: 'prn_1',
      printerName: 'Epson L3250',
      colorMode: 'color',
      paperSize: 'A4',
      sides: 'single',
      copies: 1,
      filename: 'Chart.png',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    });

    const agentRes = await app.inject({
      method: 'GET',
      url: '/agent/queue',
      headers: { 'x-device-token': 'dvt_valid_q1' },
    });
    expect(agentRes.statusCode).toBe(200);
    const agentBody = agentRes.json();
    expect(agentBody.jobs).toHaveLength(1);
    expect(agentBody.jobs[0].status).toBe('pending'); // read-only: did not mutate to processing
    expect(agentBody.summary.activePrintCount).toBe(1);

    const opRes = await app.inject({
      method: 'GET',
      url: '/studios/std_q/jobs?status=active',
      cookies: { snapprint_op: '123' },
    });
    expect(opRes.statusCode).toBe(200);
    expect(opRes.json().totalCount).toBe(1);
    expect(opRes.json().jobs[0].orderNumber).toBe('ORD-Q100');
  });

  it('allows bound desktop agent to self-unbind via POST /agent/unbind', async () => {
    const { app, db } = await setupApp();
    const res = await app.inject({
      method: 'POST',
      url: '/agent/unbind',
      headers: { 'x-device-token': 'dvt_valid_q1' },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ success: true, deviceId: 'dev_q1', status: 'unbound' });

    const dev = await db.collection('agent_devices').findOne({ deviceId: 'dev_q1' });
    expect(dev?.status).toBe('unbound');
  });

  it('emits studio realtime events on the studio bus', () => {
    const evt = emitStudioEvent({
      type: 'order.created',
      studioId: 'std_q',
      orderId: 'ord_1234',
      orderNumber: 'ORD-1234',
    });
    expect(evt?.type).toBe('order.created');
    expect(evt?.studioId).toBe('std_q');
  });
});
