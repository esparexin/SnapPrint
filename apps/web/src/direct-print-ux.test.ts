import { afterEach, describe, expect, it, vi } from 'vitest';
import type { OrderRecord } from '@snapprint/contracts';
import { deriveDirectPrintStage } from '../app/s/[slug]/direct-print-progress.js';
import { syncOperatorOrderPayment } from './payment-client.js';

function makeOrder(overrides: Partial<OrderRecord> = {}): OrderRecord {
  const now = new Date().toISOString();
  return {
    orderId: 'ord_1234567890123456',
    orderNumber: 'ORD-8F21A9',
    studioId: 'std_demo',
    sessionId: 'ses_1234567890123456',
    idempotencyKey: 'idem_12345678',
    items: [],
    totalSheets: 2,
    totalAmountMinor: 400,
    currency: 'INR',
    status: 'submitted',
    paidAmountMinor: 400,
    paymentStatus: 'PAID',
    events: [],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('Storefront Direct Print UX & Operator Payment Sync Client', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('derives Direct Print progress stages across payment, queue, printing, and completion', () => {
    expect(deriveDirectPrintStage(makeOrder()).stageIndex).toBe(0);
    expect(
      deriveDirectPrintStage(
        makeOrder({
          printJobSummary: {
            totalJobs: 2,
            pendingCount: 2,
            processingCount: 0,
            completedCount: 0,
            failedCount: 0,
            stalledCount: 0,
          },
        })
      ).stageIndex
    ).toBe(1);
    expect(
      deriveDirectPrintStage(
        makeOrder({
          status: 'processing',
          printJobSummary: {
            totalJobs: 2,
            pendingCount: 0,
            processingCount: 1,
            completedCount: 1,
            failedCount: 0,
            stalledCount: 1,
          },
        })
      )
    ).toMatchObject({ stageIndex: 2, hasIssue: true });
    expect(
      deriveDirectPrintStage(
        makeOrder({
          status: 'processing',
          printJobSummary: {
            totalJobs: 2,
            pendingCount: 0,
            processingCount: 0,
            completedCount: 2,
            failedCount: 0,
            stalledCount: 0,
          },
        })
      ).stageIndex
    ).toBe(3);
  });

  it('calls POST /studios/:studioId/orders/:orderId/payments/sync and validates OrderRecord', async () => {
    const order = makeOrder({ status: 'processing' });
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ synced: true, order }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    const res = await syncOperatorOrderPayment('std_demo', order.orderId);
    expect(res.synced).toBe(true);
    expect(res.order.orderNumber).toBe('ORD-8F21A9');
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining(`/studios/std_demo/orders/${order.orderId}/payments/sync`),
      expect.objectContaining({ method: 'POST' })
    );
  });
});
