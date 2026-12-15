import { describe, expect, it } from 'vitest';
import { hashPassword } from '@snapprint/domain/server';
import { createTestApp, seedTestStudio } from './auth-test-helper.js';

describe('Agent Pending Jobs Event-Driven Long-Polling', () => {
  async function seedStudioWithTwoDevices() {
    const ctx = await createTestApp();
    const { studioId, cookies } = await seedTestStudio(ctx, 'std_longpoll');
    const now = new Date();

    ctx.users.push({
      id: 'usr_staff_lp',
      email: 'lp_staff@example.com',
      name: 'Staff LP',
      passwordHash: await hashPassword('Password123!'),
      status: 'active',
      createdAt: now,
      updatedAt: now,
    });
    ctx.memberships.push({
      userId: 'usr_staff_lp',
      studioId,
      role: 'studio_staff',
      status: 'active',
      createdAt: now,
    });
    await ctx.db.collection('subscriptions').insertOne({
      studioId,
      plan: 'quarterly',
      status: 'active',
      startsAt: now,
      expiresAt: new Date(Date.now() + 86_400_000),
      updatedAt: now,
    });
    await ctx.db.collection('studio_printers').insertOne({
      id: 'prn_lp_1',
      studioId,
      name: 'HP LaserJet',
      driverName: 'HP Driver',
      role: 'primary',
      printMode: 'bw_only',
      isEnabled: true,
      isColorSupported: false,
      supportedPaperSizes: ['A4'],
      status: 'online',
      lastSeenAt: now,
    });
    await ctx.db.collection('agent_devices').insertMany(
      ['1', '2'].map((n) => ({
        deviceId: `dev_lp_${n}`,
        studioId,
        hostname: `PC-${n}`,
        osPlatform: 'win32',
        agentVersion: '0.2.4',
        deviceToken: `dvt_lp_${n}`,
        status: 'active',
        lastHeartbeatAt: now,
        createdAt: now,
      }))
    );

    const staffLogin = await ctx.app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'lp_staff@example.com', password: 'Password123!' },
    });
    const staffCookies = { [staffLogin.cookies[0]!.name]: staffLogin.cookies[0]!.value };
    return { ...ctx, studioId, cookies, staffCookies };
  }

  function buildOrderDoc(studioId: string, orderId: string, paymentStatus: 'PAID' | 'UNPAID') {
    const now = new Date();
    return {
      orderId,
      orderNumber: `ORD-${orderId}`,
      studioId,
      sessionId: `sess_${orderId}`,
      idempotencyKey: `idem_${orderId}`,
      items: [
        {
          assetId: `ast_${orderId}`,
          filename: 'doc.pdf',
          paperSize: 'A4',
          colorMode: 'black_and_white',
          sides: 'single_sided',
          orientation: 'portrait',
          scaling: 'fit_to_page',
          copies: 1,
          pageSelection: 'all',
          documentPageCount: 1,
          selectedPagesCount: 1,
          sheetsCount: 1,
          unitPriceMinor: 200,
          subtotalMinor: 200,
        },
      ],
      totalSheets: 1,
      totalAmountMinor: 200,
      paidAmountMinor: paymentStatus === 'PAID' ? 200 : 0,
      currency: 'INR',
      status: 'submitted',
      paymentStatus,
      createdAt: now,
      updatedAt: now,
    };
  }

  it('wakes held long-poll immediately on Start Print (PAID) and deduplicates multi-device claims', async () => {
    const { app, db, studioId, cookies } = await seedStudioWithTwoDevices();
    const orderId = 'ord_paid_longpoll_01';
    await db.collection('orders').insertOne(buildOrderDoc(studioId, orderId, 'PAID'));

    const p1 = app.inject({
      method: 'GET',
      url: '/agent/jobs/pending?waitMs=10000',
      headers: { 'x-device-token': 'dvt_lp_1' },
    });
    const p2 = app.inject({
      method: 'GET',
      url: '/agent/jobs/pending?waitMs=10000',
      headers: { 'x-device-token': 'dvt_lp_2' },
    });
    await new Promise((r) => setTimeout(r, 30));

    const startRes = await app.inject({
      method: 'PATCH',
      url: `/studios/${studioId}/orders/${orderId}/status`,
      cookies,
      payload: { status: 'processing' },
    });
    expect(startRes.statusCode).toBe(200);
    expect(await db.collection('print_jobs').find({ orderId }).toArray()).toHaveLength(1);

    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1.statusCode).toBe(200);
    expect(r2.statusCode).toBe(200);
    expect(r1.json().jobs.length + r2.json().jobs.length).toBe(1);
    await app.close();
  });

  it('does not wake long-poll for unpaid orders and wakes immediately on job requeue', async () => {
    const { app, db, studioId, cookies, staffCookies } = await seedStudioWithTwoDevices();
    const orderId = 'ord_unpaid_longpoll_01';
    await db.collection('orders').insertOne(buildOrderDoc(studioId, orderId, 'UNPAID'));

    const unpaidPoll = app.inject({
      method: 'GET',
      url: '/agent/jobs/pending?waitMs=120',
      headers: { 'x-device-token': 'dvt_lp_1' },
    });
    const blockedStart = await app.inject({
      method: 'PATCH',
      url: `/studios/${studioId}/orders/${orderId}/status`,
      cookies: staffCookies,
      payload: { status: 'processing' },
    });
    expect(blockedStart.statusCode).toBe(403);
    expect((await unpaidPoll).json()).toEqual({ jobs: [] });

    await db
      .collection('orders')
      .insertOne(buildOrderDoc(studioId, 'ord_paid_longpoll_02', 'PAID'));
    await db
      .collection('orders')
      .insertOne(buildOrderDoc(studioId, 'ord_paid_longpoll_02', 'PAID'));
    await db.collection('print_jobs').insertOne({
      jobId: 'job_failed_requeue',
      studioId,
      orderId: 'ord_paid_longpoll_02',
      itemId: 'item_1',
      assetId: 'ast_2',
      targetPrinterId: 'prn_lp_1',
      printerName: 'HP LaserJet',
      colorMode: 'bw',
      paperSize: 'A4',
      sides: 'single',
      copies: 1,
      filename: 'retry.pdf',
      status: 'failed',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const requeuePoll = app.inject({
      method: 'GET',
      url: '/agent/jobs/pending?waitMs=10000',
      headers: { 'x-device-token': 'dvt_lp_1' },
    });
    await new Promise((r) => setTimeout(r, 30));

    const requeueRes = await app.inject({
      method: 'POST',
      url: `/studios/${studioId}/jobs/job_failed_requeue/requeue`,
      cookies,
    });
    expect(requeueRes.statusCode).toBe(200);

    const woken = await requeuePoll;
    expect(woken.statusCode).toBe(200);
    expect(woken.json().jobs).toHaveLength(1);
    expect(woken.json().jobs[0].jobId).toBe('job_failed_requeue');
    await app.close();
  });

  it('releases held long-polls promptly when Fastify closes', async () => {
    const { app } = await seedStudioWithTwoDevices();
    const heldPoll = app.inject({
      method: 'GET',
      url: '/agent/jobs/pending?waitMs=25000',
      headers: { 'x-device-token': 'dvt_lp_1' },
    });

    await new Promise((r) => setTimeout(r, 30));
    const startedAt = Date.now();
    await app.close();
    const res = await heldPoll;
    expect(Date.now() - startedAt).toBeLessThan(2000);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ jobs: [] });
  });
});
