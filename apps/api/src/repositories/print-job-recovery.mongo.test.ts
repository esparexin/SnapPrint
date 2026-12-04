import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { ensureIndexes } from '../db.js';
import {
  createRealMongoTestContext,
  RealMongoTestContext,
  stopSharedTestMongoServer,
} from '../test-mongo-helper.js';
import { dispatchWaitingPaidOrders } from './print-job-queue.repository.js';

describe('Real MongoDB: Processing Order Recovery When Printer Recovers', () => {
  let ctx: RealMongoTestContext | null = null;
  afterEach(async () => {
    if (ctx) {
      await ctx.cleanup();
      ctx = null;
    }
  });
  afterAll(() => stopSharedTestMongoServer());

  it('recovers processing orders with 0 jobs (PAID or unpaid_print_override) when printer comes online', async () => {
    ctx = await createRealMongoTestContext();
    await ensureIndexes(ctx.db);
    const now = new Date();

    await ctx.db.collection('studio_printers').insertOne({
      id: 'prn_recover_2',
      studioId: 'std_recover_proc',
      deviceId: 'dev_recover_2',
      name: 'HP LaserJet',
      driverName: 'HP',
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

    const item = {
      assetId: 'ast_proc_1',
      filename: 'Doc.pdf',
      paperSize: 'A4',
      colorMode: 'black_and_white',
      sides: 'single_sided',
      copies: 1,
    };

    await ctx.db.collection('orders').insertMany([
      {
        orderId: 'ord_proc_paid_000001',
        orderNumber: 'ORD-P1',
        studioId: 'std_recover_proc',
        sessionId: 'sess_r_2',
        idempotencyKey: 'idem_rp_1',
        items: [item],
        totalSheets: 1,
        totalAmountMinor: 200,
        currency: 'INR',
        status: 'processing',
        paymentStatus: 'PAID',
        paidAmountMinor: 200,
        createdAt: now,
        updatedAt: now,
      },
      {
        orderId: 'ord_proc_override_01',
        orderNumber: 'ORD-P2',
        studioId: 'std_recover_proc',
        sessionId: 'sess_r_2',
        idempotencyKey: 'idem_rp_2',
        items: [item],
        totalSheets: 1,
        totalAmountMinor: 200,
        currency: 'INR',
        status: 'processing',
        paymentStatus: 'UNPAID',
        paidAmountMinor: 0,
        events: [
          {
            eventId: 'evt_ov_1',
            fromStatus: 'submitted',
            toStatus: 'processing',
            timestamp: now.toISOString(),
            action: 'unpaid_print_override',
          },
        ],
        createdAt: now,
        updatedAt: now,
      },
      {
        orderId: 'ord_proc_unpaid_no_ov',
        orderNumber: 'ORD-P3',
        studioId: 'std_recover_proc',
        sessionId: 'sess_r_2',
        idempotencyKey: 'idem_rp_3',
        items: [item],
        totalSheets: 1,
        totalAmountMinor: 200,
        currency: 'INR',
        status: 'processing',
        paymentStatus: 'UNPAID',
        paidAmountMinor: 0,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const count = await dispatchWaitingPaidOrders(ctx.db, 'std_recover_proc');
    expect(count).toBe(2);

    const jobs = await ctx.db
      .collection('print_jobs')
      .find({ studioId: 'std_recover_proc' })
      .toArray();
    expect(jobs.map((j) => j.orderId).sort()).toEqual([
      'ord_proc_override_01',
      'ord_proc_paid_000001',
    ]);
  });
});
