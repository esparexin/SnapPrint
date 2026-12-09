import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { ensureIndexes } from './db.js';
import {
  autoDispatchOrderPrintJobs,
  resetFailedPrintJobsForOrder,
} from './repositories/print-job-dispatch.repository.js';
import { findPrintJobsByOrderId } from './repositories/print-job.repository.js';
import {
  createRealMongoTestContext,
  RealMongoTestContext,
  stopSharedTestMongoServer,
} from './test-mongo-helper.js';

describe('Real MongoDB: Smart Paper output unit dispatch and retry', () => {
  let context: RealMongoTestContext | null = null;

  afterEach(async () => {
    if (context) {
      await context.cleanup();
      context = null;
    }
  });
  afterAll(() => stopSharedTestMongoServer());

  it('creates one job per stable one-copy output and reuses the same jobs on retry', async () => {
    context = await createRealMongoTestContext();
    await ensureIndexes(context.db);
    const now = new Date();
    const studioId = 'std_smart_paper_mongo';
    const orderId = 'ord_smart_paper_mongo_0001';
    await context.db.collection('studio_printers').insertOne({
      id: 'prn_smart_paper_mongo',
      studioId,
      deviceId: 'dev_smart_paper_mongo',
      name: 'Verified A4 printer',
      driverName: 'Test printer',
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
    const items = [1, 2].map((copy) => ({
      itemId: `sp_layout_copy_${copy}`,
      assetId: `ast_smart_paper_copy_${copy}`,
      filename: `layout-${copy}.pdf`,
      paperSize: 'A4',
      colorMode: 'black_and_white',
      sides: 'double_sided',
      pageSelection: 'all',
      copies: 1,
    }));
    await context.db.collection('orders').insertOne({
      orderId,
      orderNumber: 'SP-MONGO-1',
      studioId,
      sessionId: 'sess_smart_paper_mongo_0001',
      idempotencyKey: 'idem_smart_paper_mongo_0001',
      items,
      totalSheets: 2,
      totalAmountMinor: 300,
      currency: 'INR',
      status: 'submitted',
      paymentStatus: 'PAID',
      createdAt: now,
      updatedAt: now,
    });

    const initialJobs = await autoDispatchOrderPrintJobs(context.db, studioId, orderId);
    expect(initialJobs).toHaveLength(2);
    expect(initialJobs.map((job) => job.itemId).sort()).toEqual([
      'sp_layout_copy_1',
      'sp_layout_copy_2',
    ]);
    expect(initialJobs.every((job) => job.copies === 1 && job.sides === 'double')).toBe(true);

    await context.db
      .collection('print_jobs')
      .updateOne(
        { studioId, orderId, itemId: 'sp_layout_copy_1' },
        { $set: { status: 'failed', errorMessage: 'Test retry' } }
      );
    const retry = await resetFailedPrintJobsForOrder(context.db, studioId, orderId);
    expect(retry.resetCount).toBe(1);
    expect(retry.jobs.find((job) => job.itemId === 'sp_layout_copy_1')?.status).toBe('pending');
    expect(
      (await findPrintJobsByOrderId(context.db, orderId, studioId)).map((job) => job.jobId).sort()
    ).toEqual(initialJobs.map((job) => job.jobId).sort());
  });

  it('uses separate stable copy/group jobs under concurrent dispatch and duplicate replay', async () => {
    context = await createRealMongoTestContext();
    await ensureIndexes(context.db);
    const now = new Date();
    const studioId = 'std_smart_paper_group_mongo';
    const orderId = 'ord_smart_paper_group_mongo';
    await context.db.collection('studio_printers').insertOne({
      id: 'prn_smart_paper_group_mongo',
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
      isEnabled: true,
      isDefaultOsPrinter: true,
      lastSeenAt: now,
      createdAt: now,
      updatedAt: now,
    });
    const items = ['bw', 'color'].flatMap((group) =>
      [1, 2].map((copy) => ({
        itemId: `sp_layout_copy_${copy}_group_${group}`,
        assetId: `ast_smart_paper_${group}_copy_${copy}`,
        filename: `layout-copy-${copy}-${group}.pdf`,
        paperSize: 'A4',
        colorMode: group === 'bw' ? 'black_and_white' : 'color',
        sides: group === 'bw' ? 'single_sided' : 'double_sided',
        pageSelection: 'all',
        copies: 1,
      }))
    );
    await context.db.collection('orders').insertOne({
      orderId,
      orderNumber: 'SP-GROUP-MONGO',
      studioId,
      sessionId: 'sess_smart_paper_group_mongo',
      idempotencyKey: 'idem_smart_paper_group_mongo',
      items,
      totalSheets: 4,
      totalAmountMinor: 600,
      currency: 'INR',
      status: 'submitted',
      paymentStatus: 'PAID',
      createdAt: now,
      updatedAt: now,
    });

    const [first, second] = await Promise.all([
      autoDispatchOrderPrintJobs(context.db, studioId, orderId),
      autoDispatchOrderPrintJobs(context.db, studioId, orderId),
    ]);
    const replay = await autoDispatchOrderPrintJobs(context.db, studioId, orderId);
    const jobs = await findPrintJobsByOrderId(context.db, orderId, studioId);

    expect(jobs).toHaveLength(4);
    expect(new Set(jobs.map((job) => job.itemId)).size).toBe(4);
    expect(jobs.every((job) => job.copies === 1)).toBe(true);
    expect(replay.map((job) => job.jobId).sort()).toEqual(jobs.map((job) => job.jobId).sort());
    expect(first.length + second.length).toBeGreaterThanOrEqual(4);
  });

  it('recovers partial missing sp_* jobs without duplicating existing jobs', async () => {
    context = await createRealMongoTestContext();
    await ensureIndexes(context.db);
    const now = new Date();
    const studioId = 'std_sp_partial_mongo';
    const orderId = 'ord_sp_partial_mongo';
    await context.db.collection('studio_printers').insertOne({
      id: 'prn_sp_partial_mongo',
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
      isEnabled: true,
      isDefaultOsPrinter: true,
      lastSeenAt: now,
      createdAt: now,
      updatedAt: now,
    });
    const items = [1, 2].map((g) => ({
      itemId: `sp_partial_copy_1_group_${g}`,
      assetId: `ast_partial_${g}`,
      filename: `layout-${g}.pdf`,
      paperSize: 'A4',
      colorMode: 'black_and_white',
      sides: 'single_sided',
      pageSelection: 'all',
      copies: 1,
    }));
    await context.db.collection('orders').insertOne({
      orderId,
      orderNumber: 'SP-PARTIAL',
      studioId,
      sessionId: 'sess_sp_partial_mongo',
      idempotencyKey: 'idem_sp_partial_mongo',
      items,
      totalSheets: 2,
      totalAmountMinor: 400,
      currency: 'INR',
      status: 'submitted',
      paymentStatus: 'PAID',
      createdAt: now,
      updatedAt: now,
    });
    await context.db.collection('print_jobs').insertOne({
      jobId: 'job_existing_partial_1',
      studioId,
      orderId,
      itemId: 'sp_partial_copy_1_group_1',
      assetId: 'ast_partial_1',
      targetPrinterId: 'prn_sp_partial_mongo',
      printerName: 'Verified A4 printer',
      colorMode: 'bw',
      paperSize: 'A4',
      sides: 'single',
      copies: 1,
      filename: 'layout-1.pdf',
      status: 'completed',
      createdAt: now,
      updatedAt: now,
    });

    const jobs = await autoDispatchOrderPrintJobs(context.db, studioId, orderId);
    expect(jobs).toHaveLength(2);
    expect(jobs.find((j) => j.itemId === 'sp_partial_copy_1_group_1')?.jobId).toBe(
      'job_existing_partial_1'
    );
    expect(jobs.find((j) => j.itemId === 'sp_partial_copy_1_group_2')?.status).toBe('pending');
  });
});
