import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { ensureIndexes } from '../db.js';
import { reconcileOrderPaymentAndDispatch } from '../payment-sync.js';
import { atomicClaimNextPendingJobs } from './print-job-claim.repository.js';
import {
  autoDispatchOrderPrintJobs,
  resetFailedPrintJobsForOrder,
} from './print-job-dispatch.repository.js';
import {
  createPrintJobs,
  findPrintJobsByOrderId,
  updatePrintJobStatus,
} from './print-job.repository.js';
import { recordWebhookEvent } from './webhook.repository.js';
import {
  createRealMongoTestContext,
  RealMongoTestContext,
  stopSharedTestMongoServer,
} from '../test-mongo-helper.js';

describe('Real MongoDB: Concurrent Dispatch, Partial Recovery & Agent State', () => {
  let ctx: RealMongoTestContext | null = null;
  afterEach(async () => {
    if (ctx) {
      await ctx.cleanup();
      ctx = null;
    }
  });
  afterAll(() => stopSharedTestMongoServer());

  async function seedStudioAndPrinter(studioId: string, deviceId = 'dev_1') {
    const now = new Date();
    await ctx!.db.collection('studios').insertOne({
      id: studioId,
      slug: `slug-${studioId}`,
      name: 'Real DB Test Studio',
      status: 'active',
      settings: { currency: 'INR', paymentPolicy: 'payment_required' },
      createdAt: now,
      updatedAt: now,
    });
    await ctx!.db.collection('studio_printers').insertOne({
      id: 'prn_real_1',
      studioId,
      deviceId,
      name: 'Real Laser 1',
      driverName: 'Real Laser 1 Driver',
      role: 'primary',
      isColorSupported: false,
      supportedPaperSizes: ['A4'],
      duplexSupport: 'supported',
      supportedDuplexSizes: ['A4'],
      capabilityProvenance: 'verified',
      status: 'online',
      isEnabled: true,
      isDefaultOsPrinter: true,
      lastSeenAt: now,
      createdAt: now,
      updatedAt: now,
    });
  }

  const itemSpec = (assetId: string, filename: string) => ({
    assetId,
    filename,
    paperSize: 'A4' as const,
    colorMode: 'black_and_white' as const,
    sides: 'single_sided' as const,
    copies: 1,
  });

  it('recovers partial multi-item dispatch, stale dispatch locks, and concurrent webhook + Start Print races', async () => {
    ctx = await createRealMongoTestContext();
    await ensureIndexes(ctx.db);
    await seedStudioAndPrinter('std_race');

    const now = new Date();
    const multiOrderId = 'ord_multi_0000000001';
    await ctx.db.collection('orders').insertOne({
      orderId: multiOrderId,
      orderNumber: 'ORD-M1',
      studioId: 'std_race',
      sessionId: 'sess_race_0000000001',
      idempotencyKey: 'idem_m1_000000000001',
      items: [itemSpec('ast_1', 'one.pdf'), itemSpec('ast_2', 'two.pdf')],
      totalSheets: 2,
      totalAmountMinor: 1000,
      currency: 'INR',
      status: 'submitted',
      paymentStatus: 'PAID',
      paidAmountMinor: 1000,
      jobsDispatchLockUntil: new Date(Date.now() - 5000),
      createdAt: now,
      updatedAt: now,
    });
    await ctx.db.collection('print_jobs').insertOne({
      jobId: 'job_existing_item1',
      studioId: 'std_race',
      orderId: multiOrderId,
      itemId: 'item_1',
      assetId: 'ast_1',
      targetPrinterId: 'prn_real_1',
      printerName: 'Real Laser 1',
      deviceId: 'dev_1',
      colorMode: 'bw',
      paperSize: 'A4',
      sides: 'single',
      copies: 1,
      filename: 'one.pdf',
      status: 'completed',
      completedAt: now,
      createdAt: now,
      updatedAt: now,
    });

    const results = await Promise.all([
      autoDispatchOrderPrintJobs(ctx.db, 'std_race', multiOrderId),
      autoDispatchOrderPrintJobs(ctx.db, 'std_race', multiOrderId),
      autoDispatchOrderPrintJobs(ctx.db, 'std_race', multiOrderId),
      autoDispatchOrderPrintJobs(ctx.db, 'std_race', multiOrderId),
    ]);
    for (const r of results) expect(r).toHaveLength(2);

    const jobs = await findPrintJobsByOrderId(ctx.db, multiOrderId, 'std_race');
    expect(jobs.find((j) => j.itemId === 'item_1')?.jobId).toBe('job_existing_item1');
    expect(jobs.find((j) => j.itemId === 'item_1')?.status).toBe('completed');
    expect(jobs.find((j) => j.itemId === 'item_2')?.status).toBe('pending');

    const dupFallback = await createPrintJobs(ctx.db, [
      {
        jobId: 'job_dup_direct',
        studioId: 'std_race',
        orderId: multiOrderId,
        itemId: 'item_2',
        assetId: 'ast_2',
        targetPrinterId: 'prn_real_1',
        printerName: 'Real Laser 1',
        colorMode: 'bw',
        paperSize: 'A4',
        sides: 'single',
        copies: 1,
        filename: 'two.pdf',
        status: 'pending',
        createdAt: now.toISOString(),
      },
    ]);
    expect(dupFallback).toHaveLength(2);

    const order = await ctx.db.collection('orders').findOne({ orderId: multiOrderId });
    expect(order?.status).toBe('processing');
    expect(order?.jobsDispatchedAt).toBeInstanceOf(Date);
    expect(order?.jobsDispatchLockUntil).toBeUndefined();
  });

  it('reconciles cash & duplicate webhooks into single job, handles lease expiration, ACKs, and tenant-scoped retries', async () => {
    ctx = await createRealMongoTestContext();
    await ensureIndexes(ctx.db);
    await seedStudioAndPrinter('std_a', 'dev_a1');

    const now = new Date();
    const cashOrderId = 'ord_cash_00000000001';
    const cashSessionId = 'sess_cash_0000000001';
    await ctx.db.collection('orders').insertOne({
      orderId: cashOrderId,
      orderNumber: 'ORD-C1',
      studioId: 'std_a',
      sessionId: cashSessionId,
      idempotencyKey: 'idem_c1_000000000001',
      items: [itemSpec('ast_c1', 'c1.pdf')],
      totalSheets: 1,
      totalAmountMinor: 500,
      currency: 'INR',
      status: 'submitted',
      paymentStatus: 'UNPAID',
      paidAmountMinor: 0,
      createdAt: now,
      updatedAt: now,
    });
    await ctx.db.collection('payments').insertOne({
      paymentId: 'pay_cash_00000000001',
      orderId: cashOrderId,
      studioId: 'std_a',
      sessionId: cashSessionId,
      method: 'counter_cash',
      amountMinor: 500,
      currency: 'INR',
      status: 'SUCCEEDED',
      createdAt: now,
      updatedAt: now,
    });

    const wh1 = await recordWebhookEvent(ctx.db, {
      eventId: 'evt_wh_dup_1',
      eventType: 'payment.captured',
      payload: {},
      processedAt: now.toISOString(),
    });
    const wh2 = await recordWebhookEvent(ctx.db, {
      eventId: 'evt_wh_dup_1',
      eventType: 'payment.captured',
      payload: {},
      processedAt: now.toISOString(),
    });
    expect(wh1.alreadyProcessed).toBe(false);
    expect(wh2.alreadyProcessed).toBe(true);

    await Promise.all([
      reconcileOrderPaymentAndDispatch(ctx.db, 'std_a', cashOrderId, 500),
      reconcileOrderPaymentAndDispatch(ctx.db, 'std_a', cashOrderId, 500),
    ]);

    const [claimed1, claimed2] = await Promise.all([
      atomicClaimNextPendingJobs(ctx.db, 'std_a', 'dev_a1'),
      atomicClaimNextPendingJobs(ctx.db, 'std_a', 'dev_a1'),
    ]);
    expect(claimed1.length + claimed2.length).toBe(1);
    const jobId = (claimed1[0] || claimed2[0])!.jobId;

    await ctx.db
      .collection('print_jobs')
      .updateOne({ jobId }, { $set: { leaseExpiresAt: new Date(Date.now() - 5000) } });
    await atomicClaimNextPendingJobs(ctx.db, 'std_a', 'dev_a1');
    expect((await ctx.db.collection('print_jobs').findOne({ jobId }))?.status).toBe('stalled');

    expect(
      await updatePrintJobStatus(ctx.db, 'std_a', jobId, 'completed', undefined, 'dev_rogue')
    ).toBe(false);
    expect(
      await updatePrintJobStatus(ctx.db, 'std_a', jobId, 'completed', undefined, 'dev_a1')
    ).toBe(true);
    expect(await updatePrintJobStatus(ctx.db, 'std_a', jobId, 'failed', 'Late err', 'dev_a1')).toBe(
      false
    );
    expect(
      await updatePrintJobStatus(ctx.db, 'std_a', jobId, 'completed', undefined, 'dev_a1')
    ).toBe(true);

    await ctx.db
      .collection('print_jobs')
      .updateOne({ jobId }, { $set: { status: 'failed', errorMessage: 'Paper out' } });
    expect((await resetFailedPrintJobsForOrder(ctx.db, 'std_b', cashOrderId)).resetCount).toBe(0);
    const retryOk = await resetFailedPrintJobsForOrder(ctx.db, 'std_a', cashOrderId);
    expect(retryOk.resetCount).toBe(1);
    expect(retryOk.jobs[0]!.status).toBe('pending');
  });
});
