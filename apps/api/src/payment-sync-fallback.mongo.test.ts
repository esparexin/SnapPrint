import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { ensureIndexes } from './db.js';
import { syncPendingGatewayPaymentsForOrder } from './payment-sync.js';
import { summarizePrintJobsForOrder } from './repositories/print-job-queue.repository.js';
import {
  createRealMongoTestContext,
  RealMongoTestContext,
  stopSharedTestMongoServer,
} from './test-mongo-helper.js';

describe('Real MongoDB: Razorpay Payment Sync Fallback & Print Job Summary', () => {
  let ctx: RealMongoTestContext | null = null;
  afterEach(async () => {
    if (ctx) {
      await ctx.cleanup();
      ctx = null;
    }
  });
  afterAll(() => stopSharedTestMongoServer());

  it('reconciles pending Razorpay capture, dispatches print job once, and summarizes order jobs', async () => {
    ctx = await createRealMongoTestContext();
    await ensureIndexes(ctx.db);
    const now = new Date();

    await ctx.db.collection('studio_printers').insertOne({
      id: 'prn_m_1',
      studioId: 'std_mongo_sync',
      deviceId: 'dev_ms_1',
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
    await ctx.db.collection('orders').insertOne({
      orderId: 'ord_mongo_sync_00001',
      orderNumber: 'ORD-MSYNC1',
      studioId: 'std_mongo_sync',
      sessionId: 'sess_ms_0000000001',
      idempotencyKey: 'idem_ms_1',
      items: [
        {
          assetId: 'ast_ms_1',
          filename: 'Thesis.pdf',
          paperSize: 'A4',
          colorMode: 'black_and_white',
          sides: 'single_sided',
          copies: 1,
        },
      ],
      totalSheets: 4,
      totalAmountMinor: 800,
      currency: 'INR',
      status: 'submitted',
      paidAmountMinor: 0,
      paymentStatus: 'UNPAID',
      events: [],
      createdAt: now,
      updatedAt: now,
    });
    await ctx.db.collection('payments').insertOne({
      paymentId: 'pay_ms_1234567890',
      orderId: 'ord_mongo_sync_00001',
      studioId: 'std_mongo_sync',
      method: 'razorpay',
      amountMinor: 800,
      currency: 'INR',
      status: 'CREATED',
      gatewayOrderId: 'order_gw_ms_1',
      createdAt: now,
      updatedAt: now,
    });

    const gateway = {
      getKeyId: () => 'rzp_test_ms',
      createGatewayOrder: async () => ({
        gatewayOrderId: 'order_gw_ms_1',
        amountMinor: 800,
        currency: 'INR',
      }),
      verifyPaymentSignature: () => true,
      verifyWebhookSignature: () => false,
      refundPayment: async () => ({
        refundId: 'rfnd_1',
        paymentId: 'pay_1',
        amountMinor: 800,
        status: 'processed' as const,
      }),
      fetchGatewayOrderPayments: async () => ({
        captured: true,
        gatewayPaymentId: 'pay_captured_ms_1',
        capturedAt: now.toISOString(),
      }),
    };

    const first = await syncPendingGatewayPaymentsForOrder(
      ctx.db,
      'std_mongo_sync',
      'ord_mongo_sync_00001',
      800,
      gateway
    );
    expect(first.synced).toBe(true);
    expect(first.order?.paymentStatus).toBe('PAID');

    const second = await syncPendingGatewayPaymentsForOrder(
      ctx.db,
      'std_mongo_sync',
      'ord_mongo_sync_00001',
      800,
      gateway
    );
    expect(second.synced).toBe(false);

    const summary = await summarizePrintJobsForOrder(
      ctx.db,
      'std_mongo_sync',
      'ord_mongo_sync_00001'
    );
    expect(summary).toEqual({
      totalJobs: 1,
      pendingCount: 1,
      processingCount: 0,
      completedCount: 0,
      failedCount: 0,
      stalledCount: 0,
    });
  });
});
