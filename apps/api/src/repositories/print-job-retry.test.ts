import { describe, expect, it } from 'vitest';
import { createMockDb } from '../mock-db.js';
import {
  createPrintJobs,
  findPrintJobsByOrderId,
  resetFailedPrintJobsForOrder,
} from './print-job.repository.js';

describe('resetFailedPrintJobsForOrder', () => {
  const studioId = 'std_test_studio';
  const orderId = 'ord_1234567890abcdef';

  it('resets failed print jobs back to pending and clears lease/errors', async () => {
    const { db } = createMockDb();
    const now = new Date();
    await db.collection('orders').insertOne({
      orderId,
      orderNumber: 'ORD-RETRY-1',
      studioId,
      sessionId: 'sess_retry_1',
      idempotencyKey: 'idem_retry_1',
      items: [],
      totalSheets: 2,
      totalAmountMinor: 400,
      paidAmountMinor: 400,
      currency: 'INR',
      status: 'processing',
      paymentStatus: 'PAID',
      createdAt: now,
      updatedAt: now,
    });

    await createPrintJobs(db, [
      {
        jobId: 'job_1',
        studioId,
        orderId,
        itemId: 'item_1',
        assetId: 'asset_1',
        targetPrinterId: 'prn_1',
        printerName: 'LaserJet 1',
        colorMode: 'bw',
        paperSize: 'A4',
        sides: 'single',
        copies: 1,
        filename: 'file.pdf',
        status: 'pending',
        createdAt: now.toISOString(),
      },
      {
        jobId: 'job_2',
        studioId,
        orderId,
        itemId: 'item_2',
        assetId: 'asset_2',
        targetPrinterId: 'prn_1',
        printerName: 'LaserJet 1',
        colorMode: 'bw',
        paperSize: 'A4',
        sides: 'single',
        copies: 1,
        filename: 'file2.pdf',
        status: 'pending',
        createdAt: now.toISOString(),
      },
    ]);

    // Mark job_1 as failed with error and device lease
    await db.collection('print_jobs').updateOne(
      { jobId: 'job_1' },
      {
        $set: {
          status: 'failed',
          errorMessage: 'Paper jam in tray 2',
          claimedByDeviceId: 'dev_123',
          claimedAt: now,
          leaseExpiresAt: new Date(Date.now() + 60000),
        },
      }
    );

    const result = await resetFailedPrintJobsForOrder(db, studioId, orderId);
    expect(result.resetCount).toBe(1);

    const jobs = await findPrintJobsByOrderId(db, orderId, studioId);
    const job1 = jobs.find((j) => j.jobId === 'job_1');
    expect(job1?.status).toBe('pending');
    expect(job1?.errorMessage).toBeUndefined();
    expect(job1?.claimedByDeviceId).toBeUndefined();
    expect(job1?.leaseExpiresAt).toBeUndefined();
  });

  it('returns resetCount=0 when no failed jobs exist for order', async () => {
    const { db } = createMockDb();
    const result = await resetFailedPrintJobsForOrder(db, studioId, 'ord_nonexistent');
    expect(result.resetCount).toBe(0);
  });

  it('refreshes stale job deviceId from re-paired studio_printers on retry', async () => {
    const { db } = createMockDb();
    const now = new Date();
    await db.collection('orders').insertOne({
      orderId,
      orderNumber: 'ORD-RETRY-2',
      studioId,
      sessionId: 'sess_retry_2',
      idempotencyKey: 'idem_retry_2',
      items: [],
      totalSheets: 1,
      totalAmountMinor: 200,
      paidAmountMinor: 200,
      currency: 'INR',
      status: 'processing',
      paymentStatus: 'PAID',
      createdAt: now,
      updatedAt: now,
    });
    await db.collection('studio_printers').insertOne({
      id: 'prn_1',
      studioId,
      deviceId: 'dev_new_pair',
      name: 'LaserJet Pro New',
      role: 'primary',
      isColorSupported: false,
      supportedPaperSizes: ['A4'],
      status: 'online',
      createdAt: now,
      updatedAt: now,
    });
    await createPrintJobs(db, [
      {
        jobId: 'job_stale_1',
        studioId,
        orderId,
        itemId: 'item_1',
        assetId: 'asset_1',
        targetPrinterId: 'prn_1',
        printerName: 'LaserJet Old',
        deviceId: 'dev_old_pair',
        colorMode: 'bw',
        paperSize: 'A4',
        sides: 'single',
        copies: 1,
        filename: 'file.pdf',
        status: 'pending',
        createdAt: now.toISOString(),
      },
    ]);
    await db
      .collection('print_jobs')
      .updateOne(
        { studioId, jobId: 'job_stale_1' },
        { $set: { status: 'failed', errorMessage: 'Download timeout' } }
      );

    const result = await resetFailedPrintJobsForOrder(db, studioId, orderId);
    expect(result.resetCount).toBe(1);
    const [job] = await findPrintJobsByOrderId(db, orderId, studioId);
    expect(job?.status).toBe('pending');
    expect(job?.deviceId).toBe('dev_new_pair');
    expect(job?.printerName).toBe('LaserJet Pro New');
  });

  it('refuses to reset failed print jobs when order is UNPAID', async () => {
    const { db } = createMockDb();
    const now = new Date();
    await db.collection('orders').insertOne({
      orderId,
      orderNumber: 'ORD-RETRY-UNPAID',
      studioId,
      sessionId: 'sess_retry_3',
      idempotencyKey: 'idem_retry_3',
      items: [],
      totalSheets: 1,
      totalAmountMinor: 200,
      paidAmountMinor: 0,
      currency: 'INR',
      status: 'processing',
      paymentStatus: 'UNPAID',
      createdAt: now,
      updatedAt: now,
    });
    await createPrintJobs(db, [
      {
        jobId: 'job_unpaid_1',
        studioId,
        orderId,
        itemId: 'item_1',
        assetId: 'asset_1',
        targetPrinterId: 'prn_1',
        printerName: 'LaserJet',
        colorMode: 'bw',
        paperSize: 'A4',
        sides: 'single',
        copies: 1,
        filename: 'file.pdf',
        status: 'pending',
        createdAt: now.toISOString(),
      },
    ]);
    await db
      .collection('print_jobs')
      .updateOne({ studioId, jobId: 'job_unpaid_1' }, { $set: { status: 'failed' } });

    const result = await resetFailedPrintJobsForOrder(db, studioId, orderId);
    expect(result.resetCount).toBe(0);
    const [job] = await findPrintJobsByOrderId(db, orderId, studioId);
    expect(job?.status).toBe('failed');
  });
});
