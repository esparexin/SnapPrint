import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestApp } from './auth-test-helper.js';
import { hasPendingPrintJobs } from './repositories/print-job-claim.repository.js';

describe('Agent Pending Jobs Idle Pre-Check & Stalled Sweep Throttle', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  async function seedEnrolledDevice() {
    const ctx = await createTestApp();
    const studioId = 'std_idle_poll';
    const deviceId = 'dev_idle_poll';
    const deviceToken = 'dvt_idle_poll_secret_token';

    ctx.studios.push({
      id: studioId,
      slug: 'idle-poll-studio',
      name: 'Idle Poll Studio',
      status: 'active',
      settings: { currency: 'INR', autoApproveOrders: false },
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    await ctx.db.collection('agent_devices').insertOne({
      deviceId,
      studioId,
      hostname: 'SHOP-PC',
      osPlatform: 'win32',
      agentVersion: '0.2.3',
      deviceToken,
      status: 'active',
      lastHeartbeatAt: new Date(),
      createdAt: new Date(),
    });

    await ctx.db.collection('subscriptions').insertOne({
      studioId,
      plan: 'quarterly',
      status: 'active',
      startsAt: new Date(),
      expiresAt: new Date(Date.now() + 86_400_000),
      updatedAt: new Date(),
    });

    return { ...ctx, studioId, deviceId, deviceToken };
  }

  it('skips subscription/printer/claim queries on idle polls and throttles stalled sweeps to 60s', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-04T12:00:00.000Z'));

    const { app, db, studioId, deviceId, deviceToken } = await seedEnrolledDevice();
    const collectionSpy = vi.spyOn(db, 'collection');

    expect(await hasPendingPrintJobs(db, studioId)).toBe(false);

    // 1st idle poll: runs stalled sweep (once) + pending pre-check, skips subscriptions & studio_printers
    const poll1 = await app.inject({
      method: 'GET',
      url: '/agent/jobs/pending',
      headers: { 'x-device-token': deviceToken },
    });
    expect(poll1.statusCode).toBe(200);
    expect(poll1.json()).toEqual({ jobs: [] });
    const touchedCollections1 = collectionSpy.mock.calls.map((c) => c[0]);
    expect(touchedCollections1).not.toContain('subscriptions');
    expect(touchedCollections1).not.toContain('studio_printers');

    // Insert a processing job whose lease expires immediately (within the 60s throttle window)
    await db.collection('print_jobs').insertOne({
      jobId: 'job_expired_1',
      studioId,
      orderId: 'ord_exp_1',
      itemId: 'item_1',
      assetId: 'ast_1',
      targetPrinterId: 'prn_1',
      printerName: 'HP',
      deviceId,
      colorMode: 'bw',
      paperSize: 'A4',
      sides: 'single',
      copies: 1,
      filename: 'doc.pdf',
      status: 'processing',
      claimedByDeviceId: deviceId,
      leaseExpiresAt: new Date(Date.now() - 1000),
      createdAt: new Date(),
      updatedAt: new Date(Date.now() - 700_000),
    });

    collectionSpy.mockClear();
    vi.advanceTimersByTime(10_000); // 10s later (< 60s throttle)

    const poll2 = await app.inject({
      method: 'GET',
      url: '/agent/jobs/pending',
      headers: { 'x-device-token': deviceToken },
    });
    expect(poll2.statusCode).toBe(200);
    // Throttled: job remains processing until 60s sweep window elapses
    expect((await db.collection('print_jobs').findOne({ jobId: 'job_expired_1' }))?.status).toBe(
      'processing'
    );

    vi.advanceTimersByTime(55_000); // 65s total (> 60s throttle)
    const poll3 = await app.inject({
      method: 'GET',
      url: '/agent/jobs/pending',
      headers: { 'x-device-token': deviceToken },
    });
    expect(poll3.statusCode).toBe(200);
    expect((await db.collection('print_jobs').findOne({ jobId: 'job_expired_1' }))?.status).toBe(
      'stalled'
    );

    // Once a pending job for a PAID order is added, the next poll immediately claims and returns it
    await db.collection('orders').insertOne({
      orderId: 'ord_ready_1',
      orderNumber: 'ORD-OPT-1',
      studioId,
      sessionId: 'sess_opt_123456',
      idempotencyKey: 'idem_opt_1234',
      items: [],
      totalSheets: 1,
      totalAmountMinor: 200,
      paidAmountMinor: 200,
      currency: 'INR',
      status: 'processing',
      paymentStatus: 'PAID',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await db.collection('print_jobs').insertOne({
      jobId: 'job_ready_1',
      studioId,
      orderId: 'ord_ready_1',
      itemId: 'item_1',
      assetId: 'ast_2',
      targetPrinterId: 'prn_1',
      printerName: 'HP',
      deviceId,
      colorMode: 'bw',
      paperSize: 'A4',
      sides: 'single',
      copies: 1,
      filename: 'ready.pdf',
      status: 'pending',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    expect(await hasPendingPrintJobs(db, studioId)).toBe(true);

    const poll4 = await app.inject({
      method: 'GET',
      url: '/agent/jobs/pending',
      headers: { 'x-device-token': deviceToken },
    });
    expect(poll4.statusCode).toBe(200);
    expect(poll4.json().jobs).toHaveLength(1);
    expect(poll4.json().jobs[0].jobId).toBe('job_ready_1');
  });
});
