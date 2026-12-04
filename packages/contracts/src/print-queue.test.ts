import { describe, expect, it } from 'vitest';
import { OrderRecordSchema } from './document-print.js';
import { OrderPrintJobSummarySchema } from './order-print-summary.js';
import {
  AgentQueueResponseSchema,
  StudioPrintJobsQuerySchema,
  StudioPrintJobsResponseSchema,
  StudioRealtimeEventSchema,
} from './print-queue.js';

describe('Print Queue & Realtime Event Contracts', () => {
  it('validates StudioPrintJobsQuerySchema and defaults gracefully', () => {
    const empty = StudioPrintJobsQuerySchema.parse({});
    expect(empty.status).toBeUndefined();

    const active = StudioPrintJobsQuerySchema.parse({
      status: 'active',
      limit: '25',
      skip: '0',
    });
    expect(active).toEqual({ status: 'active', limit: 25, skip: 0 });
    expect(() => StudioPrintJobsQuerySchema.parse({ limit: 500 })).toThrow();
  });

  it('validates StudioPrintJobsResponseSchema with order metadata', () => {
    const now = new Date().toISOString();
    const parsed = StudioPrintJobsResponseSchema.parse({
      jobs: [
        {
          jobId: 'job_001',
          studioId: 'std_demo',
          orderId: 'ord_1234567890123456',
          orderNumber: 'ORD-8F21A9',
          customerName: 'Karthik',
          paymentStatus: 'PAID',
          orderStatus: 'processing',
          itemId: 'item_1',
          assetId: 'ast_1234567890123456',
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
      ],
      totalCount: 1,
      limit: 25,
      skip: 0,
    });
    expect(parsed.jobs).toHaveLength(1);
    expect(parsed.jobs[0].orderNumber).toBe('ORD-8F21A9');
  });

  it('validates AgentQueueResponseSchema and StudioRealtimeEventSchema', () => {
    const now = new Date().toISOString();
    const queue = AgentQueueResponseSchema.parse({
      jobs: [],
      recentOrders: [
        {
          orderId: 'ord_1234567890123456',
          orderNumber: 'ORD-7A10D4',
          customerName: 'Suresh',
          totalAmountMinor: 4000,
          paymentStatus: 'UNPAID',
          status: 'submitted',
          filenameSummary: 'Invoice_Copy.pdf',
          createdAt: now,
        },
      ],
      summary: { activePrintCount: 0, unpaidOrderCount: 1 },
      serverTime: now,
    });
    expect(queue.summary.unpaidOrderCount).toBe(1);

    const evt = StudioRealtimeEventSchema.parse({
      eventId: 'evt_1',
      type: 'order.payment_paid',
      studioId: 'std_demo',
      orderId: 'ord_1234567890123456',
      orderNumber: 'ORD-8F21A9',
      paymentStatus: 'PAID',
      orderStatus: 'processing',
      timestamp: now,
    });
    expect(evt.type).toBe('order.payment_paid');
  });

  it('validates OrderPrintJobSummarySchema on OrderRecordSchema', () => {
    const now = new Date().toISOString();
    const summary = OrderPrintJobSummarySchema.parse({
      totalJobs: 2,
      pendingCount: 1,
      processingCount: 1,
      completedCount: 0,
      failedCount: 0,
      stalledCount: 0,
    });
    expect(summary.totalJobs).toBe(2);

    const order = OrderRecordSchema.parse({
      orderId: 'ord_1234567890123456',
      orderNumber: 'ORD-8F21A9',
      studioId: 'std_demo',
      sessionId: 'ses_1234567890123456',
      idempotencyKey: 'idem_12345678',
      items: [
        {
          assetId: 'ast_1234567890123456',
          filename: 'Resume_Final.pdf',
          colorMode: 'black_and_white',
          paperSize: 'A4',
          sides: 'single_sided',
          copies: 1,
          orientation: 'portrait',
          scaling: 'fit_to_page',
          pageSelection: 'all',
          documentPageCount: 2,
          selectedPagesCount: 2,
          sheetsCount: 2,
          unitPriceMinor: 200,
          subtotalMinor: 400,
        },
      ],
      totalSheets: 2,
      totalAmountMinor: 400,
      currency: 'INR',
      status: 'processing',
      paymentStatus: 'PAID',
      printJobSummary: summary,
      createdAt: now,
      updatedAt: now,
    });
    expect(order.printJobSummary?.processingCount).toBe(1);
  });
});
