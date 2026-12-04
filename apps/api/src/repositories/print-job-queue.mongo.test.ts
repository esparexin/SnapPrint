import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { ensureIndexes } from '../db.js';
import {
  createRealMongoTestContext,
  RealMongoTestContext,
  stopSharedTestMongoServer,
} from '../test-mongo-helper.js';
import {
  dispatchWaitingPaidOrders,
  getAgentQueueSnapshot,
  listEnrichedPrintJobsByStudio,
} from './print-job-queue.repository.js';

describe('Real MongoDB: Print Queue Queries & Online Printer Dispatch Recovery', () => {
  let ctx: RealMongoTestContext | null = null;
  afterEach(async () => {
    if (ctx) {
      await ctx.cleanup();
      ctx = null;
    }
  });
  afterAll(() => stopSharedTestMongoServer());

  it('lists enriched studio print jobs, agent snapshot, and enforces studioId isolation', async () => {
    ctx = await createRealMongoTestContext();
    await ensureIndexes(ctx.db);
    const now = new Date();

    await ctx.db.collection('orders').insertMany([
      {
        orderId: 'ord_queue_paid_000001',
        orderNumber: 'ORD-8F21A9',
        studioId: 'std_q1',
        sessionId: 'sess_q1_0000000001',
        idempotencyKey: 'idem_q1_1',
        customerName: 'Karthik',
        items: [{ assetId: 'ast_1', filename: 'Resume_Final.pdf' }],
        totalSheets: 2,
        totalAmountMinor: 400,
        currency: 'INR',
        status: 'processing',
        paymentStatus: 'PAID',
        paidAmountMinor: 400,
        createdAt: now,
        updatedAt: now,
      },
      {
        orderId: 'ord_queue_unpaid_0001',
        orderNumber: 'ORD-7A10D4',
        studioId: 'std_q1',
        sessionId: 'sess_q1_0000000001',
        idempotencyKey: 'idem_q1_2',
        customerName: 'Suresh',
        items: [{ assetId: 'ast_2', filename: 'Invoice_Copy.pdf' }],
        totalSheets: 5,
        totalAmountMinor: 1000,
        currency: 'INR',
        status: 'submitted',
        paymentStatus: 'UNPAID',
        paidAmountMinor: 0,
        createdAt: now,
        updatedAt: now,
      },
      {
        orderId: 'ord_other_studio_0001',
        orderNumber: 'ORD-999999',
        studioId: 'std_other',
        sessionId: 'sess_q2_0000000001',
        idempotencyKey: 'idem_q2_1',
        customerName: 'Other',
        items: [{ assetId: 'ast_3', filename: 'Secret.pdf' }],
        totalSheets: 1,
        totalAmountMinor: 200,
        currency: 'INR',
        status: 'processing',
        paymentStatus: 'PAID',
        paidAmountMinor: 200,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    await ctx.db.collection('print_jobs').insertMany([
      {
        jobId: 'job_q1_1',
        studioId: 'std_q1',
        orderId: 'ord_queue_paid_000001',
        itemId: 'item_1',
        assetId: 'ast_1',
        targetPrinterId: 'prn_canon',
        printerName: 'Canon LBP2900',
        colorMode: 'bw',
        paperSize: 'A4',
        sides: 'single',
        copies: 2,
        filename: 'Resume_Final.pdf',
        status: 'processing',
        createdAt: now,
        updatedAt: now,
      },
      {
        jobId: 'job_q2_other',
        studioId: 'std_other',
        orderId: 'ord_other_studio_0001',
        itemId: 'item_1',
        assetId: 'ast_3',
        targetPrinterId: 'prn_other',
        printerName: 'Other Printer',
        colorMode: 'bw',
        paperSize: 'A4',
        sides: 'single',
        copies: 1,
        filename: 'Secret.pdf',
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const studioRes = await listEnrichedPrintJobsByStudio(ctx.db, 'std_q1', { status: 'active' });
    expect(studioRes.totalCount).toBe(1);
    expect(studioRes.jobs[0]).toMatchObject({
      jobId: 'job_q1_1',
      orderNumber: 'ORD-8F21A9',
      customerName: 'Karthik',
      paymentStatus: 'PAID',
    });

    const agentSnap = await getAgentQueueSnapshot(ctx.db, 'std_q1');
    expect(agentSnap.jobs).toHaveLength(1);
    expect(agentSnap.recentOrders).toHaveLength(2);
    expect(agentSnap.summary).toEqual({ activePrintCount: 1, unpaidOrderCount: 1 });
    expect(agentSnap.recentOrders.some((o) => o.orderNumber === 'ORD-999999')).toBe(false);
  });

  it('dispatches waiting PAID submitted orders when a matching printer returns online', async () => {
    ctx = await createRealMongoTestContext();
    await ensureIndexes(ctx.db);
    const now = new Date();

    await ctx.db.collection('studio_printers').insertOne({
      id: 'prn_recover_1',
      studioId: 'std_recover',
      deviceId: 'dev_recover',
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

    await ctx.db.collection('orders').insertMany([
      {
        orderId: 'ord_wait_paid_000001',
        orderNumber: 'ORD-PAID1',
        studioId: 'std_recover',
        sessionId: 'sess_r_1',
        idempotencyKey: 'idem_r_1',
        items: [
          {
            assetId: 'ast_r_1',
            filename: 'Doc.pdf',
            paperSize: 'A4',
            colorMode: 'black_and_white',
            sides: 'single_sided',
            copies: 1,
          },
        ],
        totalSheets: 1,
        totalAmountMinor: 200,
        currency: 'INR',
        status: 'submitted',
        paymentStatus: 'PAID',
        paidAmountMinor: 200,
        createdAt: now,
        updatedAt: now,
      },
      {
        orderId: 'ord_wait_unpaid_0001',
        orderNumber: 'ORD-UNP1',
        studioId: 'std_recover',
        sessionId: 'sess_r_1',
        idempotencyKey: 'idem_r_2',
        items: [
          {
            assetId: 'ast_r_2',
            filename: 'Unpaid.pdf',
            paperSize: 'A4',
            colorMode: 'black_and_white',
            sides: 'single_sided',
            copies: 1,
          },
        ],
        totalSheets: 1,
        totalAmountMinor: 200,
        currency: 'INR',
        status: 'submitted',
        paymentStatus: 'UNPAID',
        paidAmountMinor: 0,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const dispatchedCount = await dispatchWaitingPaidOrders(ctx.db, 'std_recover');
    expect(dispatchedCount).toBe(1);

    const jobs = await ctx.db.collection('print_jobs').find({ studioId: 'std_recover' }).toArray();
    expect(jobs).toHaveLength(1);
    expect(jobs[0].orderId).toBe('ord_wait_paid_000001');
  });
});
