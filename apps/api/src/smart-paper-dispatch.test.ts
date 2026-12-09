import { describe, expect, it } from 'vitest';
import { createTestApp } from './auth-test-helper.js';
import { autoDispatchOrderPrintJobs, toPrintJobRecord } from './repositories/printer.repository.js';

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

  it('sets isPrecomposedOutput only on eligible Smart Paper items and leaves normal actual_size jobs unprotected', async () => {
    const ctx = await createTestApp();
    const studioId = 'studio_precomposed_flag';
    const orderId = 'order_precomposed_flag_123';
    const now = new Date();
    await ctx.db.collection('studio_printers').insertOne({
      id: 'printer_precomposed_flag',
      studioId,
      name: 'Verified A4 printer',
      driverName: 'Test printer',
      role: 'primary',
      isColorSupported: true,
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
    await ctx.db.collection('orders').insertOne({
      orderId,
      orderNumber: 'SP-PRECOMP',
      studioId,
      sessionId: 'session_precomposed_flag',
      idempotencyKey: 'idem_precomposed_flag',
      items: [
        {
          itemId: 'sp_precomposed_item',
          assetId: 'asset_precomposed_1',
          filename: 'Smart Paper Layout — Copy 1 — Group 1.pdf',
          paperSize: 'A4',
          colorMode: 'color',
          sides: 'single_sided',
          orientation: 'portrait',
          scaling: 'actual_size',
          pageSelection: 'all',
          copies: 1,
          smartPaperLayoutHash: 'a'.repeat(64),
        },
        {
          itemId: 'normal_actual_size_item',
          assetId: 'asset_normal_actual_1',
          filename: 'id-scan.pdf',
          paperSize: 'A4',
          colorMode: 'color',
          sides: 'single_sided',
          orientation: 'landscape',
          scaling: 'actual_size',
          pageSelection: '1',
          copies: 1,
        },
      ],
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

    const smartJob = toPrintJobRecord(jobs.find((j) => j.itemId === 'sp_precomposed_item')!);
    expect(smartJob.isPrecomposedOutput).toBe(true);
    expect(smartJob.scaling).toBe('actual_size');
    expect(smartJob.orientation).toBe('portrait');

    const normalJob = toPrintJobRecord(jobs.find((j) => j.itemId === 'normal_actual_size_item')!);
    expect(normalJob.isPrecomposedOutput).toBeUndefined();
    expect(normalJob.scaling).toBe('actual_size');
    expect(normalJob.orientation).toBe('landscape');
  });
});
