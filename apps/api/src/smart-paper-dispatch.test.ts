import { describe, expect, it } from 'vitest';
import { createTestApp } from './auth-test-helper.js';
import { autoDispatchOrderPrintJobs } from './repositories/printer.repository.js';

describe('Smart Paper print dispatch', () => {
  it('dispatches each whole-layout output once using its stable item id', async () => {
    const ctx = await createTestApp();
    const studioId = 'studio_smart_paper_dispatch';
    const orderId = 'order_smart_paper_dispatch_123';
    const now = new Date();
    await ctx.db.collection('studio_printers').insertOne({
      id: 'printer_smart_paper_dispatch',
      studioId,
      name: 'Verified A4 printer',
      driverName: 'Test printer',
      role: 'active_bw',
      isColorSupported: false,
      supportedPaperSizes: ['A4'],
      duplexSupport: 'supported',
      supportedDuplexSizes: ['A4'],
      capabilityProvenance: 'verified',
      status: 'online',
      isDefaultOsPrinter: true,
      lastSeenAt: now,
      createdAt: now,
      updatedAt: now,
    });
    const items = [1, 2].map((copy) => ({
      itemId: `sp_layout_copy_${copy}`,
      assetId: `asset_smart_paper_copy_${copy}`,
      filename: `layout-${copy}.pdf`,
      paperSize: 'A4',
      colorMode: 'black_and_white',
      sides: 'single_sided',
      pageSelection: 'all',
      copies: 1,
    }));
    await ctx.db.collection('orders').insertOne({
      orderId,
      orderNumber: 'SP-DISPATCH',
      studioId,
      sessionId: 'session_smart_paper_dispatch',
      idempotencyKey: 'idem_smart_paper_dispatch',
      items,
      totalSheets: 2,
      totalAmountMinor: 400,
      currency: 'INR',
      status: 'submitted',
      paymentStatus: 'PAID',
      createdAt: now,
      updatedAt: now,
    });

    const jobs = await autoDispatchOrderPrintJobs(ctx.db, studioId, orderId);
    expect(jobs).toHaveLength(2);
    expect(jobs.map((job) => job.itemId).sort()).toEqual(['sp_layout_copy_1', 'sp_layout_copy_2']);
    expect(jobs.map((job) => job.copies)).toEqual([1, 1]);
    expect(new Set(jobs.map((job) => job.assetId)).size).toBe(2);
  });
});
