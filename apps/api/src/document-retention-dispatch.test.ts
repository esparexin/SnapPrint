import { describe, expect, it, vi } from 'vitest';
import { DOCUMENT_EXPIRED_PRINT_MESSAGE } from '@snapprint/domain';
import { runDocumentCleanupBatch } from './document-cleanup-batch.js';
import { createDocumentCleanupWorker } from './document-cleanup-worker.js';
import {
  makeRetentionAsset,
  makeRetentionOrderItem,
  seedRetentionEnv,
} from './document-retention-test-helper.js';
import { autoDispatchOrderPrintJobs } from './repositories/printer.repository.js';
import { StorageDeleteResult, StorageService } from './storage/storage-service.js';

describe('Document 24-Hour Retention: Dispatch, Agent, Retries & Background Cleanup', () => {
  it('blocks dispatch, agent claim/download, and retries for expired orders while preserving active processing jobs and history', async () => {
    const env = await seedRetentionEnv();
    const expiredAt = new Date(Date.now() - 25 * 60 * 60 * 1000);
    const asset = makeRetentionAsset(
      env.studioId,
      env.sessionId,
      'asset_order_exp_123456',
      expiredAt,
      'contract.pdf'
    );
    await env.storage.put(
      asset.storageKey,
      new TextEncoder().encode('%PDF-1.4'),
      'application/pdf'
    );
    env.photoAssets.push(asset);

    const deviceToken = 'tok_ret_dev_1';
    const deviceId = 'dev_ret_1';
    const orderId = 'ord_expired_dispatch_123';
    await env.db.collection('orders').insertOne({
      orderId,
      orderNumber: 'ORD-EXP1',
      studioId: env.studioId,
      sessionId: env.sessionId,
      idempotencyKey: 'idem_exp_ord',
      items: [makeRetentionOrderItem(asset.assetId, 'contract.pdf')],
      totalSheets: 2,
      totalAmountMinor: 400,
      currency: 'INR',
      status: 'submitted',
      paymentStatus: 'PAID',
      createdAt: expiredAt,
      updatedAt: expiredAt,
    });

    expect(await autoDispatchOrderPrintJobs(env.db, env.studioId, orderId)).toHaveLength(0);

    const startRes = await env.app.inject({
      method: 'PATCH',
      url: `/studios/${env.studioId}/orders/${orderId}/status`,
      cookies: { [env.cookie.name]: env.cookie.value },
      payload: { status: 'processing' },
    });
    expect(startRes.statusCode).toBe(410);
    expect(startRes.json().message).toBe(DOCUMENT_EXPIRED_PRINT_MESSAGE);

    await env.db.collection('print_jobs').insertMany([
      {
        jobId: 'job_pending_exp_1',
        studioId: env.studioId,
        orderId,
        itemId: 'item_1',
        assetId: asset.assetId,
        targetPrinterId: 'prn_ret_bw',
        printerName: 'HP LaserJet',
        colorMode: 'bw',
        paperSize: 'A4',
        sides: 'single',
        copies: 1,
        filename: 'contract.pdf',
        status: 'pending',
        createdAt: expiredAt,
        updatedAt: expiredAt,
      },
      {
        jobId: 'job_spooled_proc_1',
        studioId: env.studioId,
        orderId,
        itemId: 'item_2',
        assetId: asset.assetId,
        targetPrinterId: 'prn_ret_bw',
        printerName: 'HP LaserJet',
        colorMode: 'bw',
        paperSize: 'A4',
        sides: 'single',
        copies: 1,
        filename: 'contract.pdf',
        status: 'processing',
        claimedByDeviceId: deviceId,
        leaseExpiresAt: new Date(Date.now() + 600_000),
        createdAt: expiredAt,
        updatedAt: new Date(),
      },
    ]);

    const pendingRes = await env.app.inject({
      method: 'GET',
      url: '/agent/jobs/pending',
      headers: { 'x-device-token': deviceToken },
    });
    expect(pendingRes.statusCode).toBe(200);
    expect(pendingRes.json().jobs).toHaveLength(0);

    const dlRes = await env.app.inject({
      method: 'GET',
      url: '/agent/jobs/job_spooled_proc_1/document',
      headers: { 'x-device-token': deviceToken },
    });
    expect(dlRes.statusCode).toBe(410);

    const retryRes = await env.app.inject({
      method: 'POST',
      url: `/studios/${env.studioId}/orders/${orderId}/retry-print`,
      cookies: { [env.cookie.name]: env.cookie.value },
    });
    expect(retryRes.statusCode).toBe(410);

    const requeueRes = await env.app.inject({
      method: 'POST',
      url: `/studios/${env.studioId}/jobs/job_pending_exp_1/requeue`,
      cookies: { [env.cookie.name]: env.cookie.value },
    });
    expect(requeueRes.statusCode).toBe(410);

    const summary = await runDocumentCleanupBatch({
      db: env.db,
      storage: env.storage,
      holderId: 'test_worker',
    });
    expect(summary.deleted).toBe(1);
    expect(await env.storage.get(asset.storageKey)).toBeNull();

    const updatedOrder = await env.db.collection('orders').findOne({ orderId });
    expect(updatedOrder?.status).toBe('submitted');
    expect(updatedOrder?.paymentStatus).toBe('PAID');
    expect((updatedOrder?.items as Array<{ isDeleted?: boolean }>)[0]?.isDeleted).toBe(true);
    expect((updatedOrder?.items as Array<{ filename: string }>)[0]?.filename).toBe('contract.pdf');

    const spooledJob = await env.db
      .collection('print_jobs')
      .findOne({ jobId: 'job_spooled_proc_1' });
    expect(spooledJob?.status).toBe('processing');
  });

  it('handles storage failures safely with retries, shared assets & crash recovery', async () => {
    const env = await seedRetentionEnv();
    const expiredAt = new Date(Date.now() - 26 * 60 * 60 * 1000);
    const sharedAsset = makeRetentionAsset(
      env.studioId,
      env.sessionId,
      'asset_shared_cleanup_1',
      expiredAt,
      'shared.pdf'
    );
    env.photoAssets.push({
      ...sharedAsset,
      deletionStatus: 'deletion_pending',
      deletionLockUntil: new Date(Date.now() - 5000),
      deletionLockedBy: 'crashed_worker',
    });

    const baseItem = makeRetentionOrderItem(sharedAsset.assetId, 'shared.pdf');
    await env.db.collection('orders').insertMany([
      {
        orderId: 'ord_shared_order_0001',
        orderNumber: 'ORD-S1',
        studioId: env.studioId,
        sessionId: env.sessionId,
        idempotencyKey: 'idem_s1',
        items: [baseItem],
        totalSheets: 1,
        totalAmountMinor: 100,
        currency: 'INR',
        status: 'completed',
        paymentStatus: 'PAID',
        createdAt: expiredAt,
        updatedAt: expiredAt,
      },
      {
        orderId: 'ord_shared_order_0002',
        orderNumber: 'ORD-S2',
        studioId: env.studioId,
        sessionId: env.sessionId,
        idempotencyKey: 'idem_s2',
        items: [baseItem],
        totalSheets: 1,
        totalAmountMinor: 100,
        currency: 'INR',
        status: 'ready',
        paymentStatus: 'PAID',
        createdAt: expiredAt,
        updatedAt: expiredAt,
      },
    ]);

    let failFirst = true;
    const flakyStorage: StorageService = {
      put: vi.fn(),
      get: vi.fn().mockResolvedValue(null),
      delete: vi.fn().mockResolvedValue(true),
      deleteWithResult: vi.fn(async (): Promise<StorageDeleteResult> => {
        if (failFirst) {
          failFirst = false;
          return { outcome: 'transient_failure', errorMessage: 'Cloudinary 503' };
        }
        return { outcome: 'deleted' };
      }),
    };

    const worker = createDocumentCleanupWorker({
      getDb: () => env.db,
      getStorage: () => flakyStorage,
      intervalMs: 60_000,
    });

    const run1 = await worker.runOnce(new Date());
    expect(run1?.transientFailures).toBe(1);
    const afterFailAsset = await env.db
      .collection('photo_assets')
      .findOne({ assetId: sharedAsset.assetId });
    expect(afterFailAsset?.deletionStatus).toBe('deletion_pending');
    expect(afterFailAsset?.deletionAttempts).toBe(1);

    const run2 = await worker.runOnce(new Date(Date.now() + 5 * 60_000));
    expect(run2?.deleted).toBe(1);
    expect(flakyStorage.deleteWithResult).toHaveBeenCalledTimes(2);

    const ord1Done = await env.db
      .collection('orders')
      .findOne({ orderId: 'ord_shared_order_0001' });
    const ord2Done = await env.db
      .collection('orders')
      .findOne({ orderId: 'ord_shared_order_0002' });
    expect((ord1Done?.items as Array<{ isDeleted?: boolean }>)[0]?.isDeleted).toBe(true);
    expect((ord2Done?.items as Array<{ isDeleted?: boolean }>)[0]?.isDeleted).toBe(true);
    await worker.stop();
  });
});
