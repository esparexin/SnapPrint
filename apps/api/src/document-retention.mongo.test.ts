import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { calculateDocumentExpiry } from '@snapprint/domain';
import { ensureIndexes } from './db.js';
import { runDocumentCleanupBatch } from './document-cleanup-batch.js';
import { deleteOrderDocumentByOperator } from './document-lifecycle.js';
import {
  acquireAssetDeletionLock,
  acquireWorkerLease,
  claimNextExpiredAssetForDeletion,
  releaseExpiredAssetLocks,
  releaseWorkerLease,
  renewWorkerLease,
} from './repositories/photo-asset-retention.repository.js';
import { MemoryStorageService } from './storage/storage-service.js';
import {
  createRealMongoTestContext,
  RealMongoTestContext,
  stopSharedTestMongoServer,
} from './test-mongo-helper.js';

describe('Real MongoDB: Document Retention Concurrency, Leases & Indexes', () => {
  let ctx: RealMongoTestContext | null = null;

  afterEach(async () => {
    if (ctx) {
      await ctx.cleanup();
      ctx = null;
    }
  });

  afterAll(async () => {
    await stopSharedTestMongoServer();
  });

  it('renews only the live holder and fences it after another process takes over', async () => {
    ctx = await createRealMongoTestContext();
    const { db } = ctx;
    await ensureIndexes(db);

    const lease = 'smart_paper_submission:lease-test';
    const now = Date.now();
    const at = (ms: number) => new Date(now + ms);
    expect(await acquireWorkerLease(db, lease, 'first', 45_000, at(0))).toBe(true);
    expect(await renewWorkerLease(db, lease, 'second', 45_000, at(15_000))).toBe(false);
    expect(await renewWorkerLease(db, lease, 'first', 45_000, at(15_000))).toBe(true);
    expect(await acquireWorkerLease(db, lease, 'second', 45_000, at(45_000))).toBe(false);
    expect(await acquireWorkerLease(db, lease, 'second', 45_000, at(60_000))).toBe(true);
    expect(await renewWorkerLease(db, lease, 'first', 45_000, at(60_000))).toBe(false);
    await releaseWorkerLease(db, lease, 'first');
    expect(await renewWorkerLease(db, lease, 'second', 45_000, at(61_000))).toBe(true);
  });

  it('prevents overlapping worker leases, atomic-claims expired assets without duplicates, and reconciles manual vs auto race', async () => {
    ctx = await createRealMongoTestContext();
    const { db } = ctx;
    await ensureIndexes(db);

    const now = new Date();
    // 1. Worker lease prevents overlapping instances
    expect(await acquireWorkerLease(db, 'document_cleanup_worker', 'holder_1', 60_000, now)).toBe(
      true
    );
    expect(await acquireWorkerLease(db, 'document_cleanup_worker', 'holder_2', 60_000, now)).toBe(
      false
    );
    await releaseWorkerLease(db, 'document_cleanup_worker', 'holder_1');
    expect(await acquireWorkerLease(db, 'document_cleanup_worker', 'holder_2', 60_000, now)).toBe(
      true
    );
    await releaseWorkerLease(db, 'document_cleanup_worker', 'holder_2');

    // 2. Concurrent asset claim & manual/auto race safety
    const expiredAt = new Date(now.getTime() - 25 * 60 * 60 * 1000);
    const storage = new MemoryStorageService(true);
    const key = 'studios/std_m1/sess_mongo_race_1234/asset_mongo_race_1/doc.pdf';
    await storage.put(key, new TextEncoder().encode('%PDF-1.4'), 'application/pdf');

    await db.collection('photo_assets').insertOne({
      assetId: 'asset_mongo_race_1',
      studioId: 'std_m1',
      sessionId: 'sess_mongo_race_1234',
      originalFilename: 'doc.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 50,
      storageKey: key,
      createdAt: expiredAt,
      expiresAt: calculateDocumentExpiry(expiredAt),
      deletionStatus: 'active',
      deletionAttempts: 0,
    });

    await db.collection('orders').insertOne({
      orderId: 'ord_mongo_race_0001',
      orderNumber: 'ORD-MR1',
      studioId: 'std_m1',
      sessionId: 'sess_mongo_race_1234',
      idempotencyKey: 'idem_mr1',
      items: [
        {
          assetId: 'asset_mongo_race_1',
          filename: 'doc.pdf',
          paperSize: 'A4',
          colorMode: 'black_and_white',
          sides: 'single_sided',
          orientation: 'portrait',
          scaling: 'fit_to_page',
          pageSelection: 'all',
          copies: 1,
          documentPageCount: 1,
          selectedPagesCount: 1,
          sheetsCount: 1,
          unitPriceMinor: 100,
          subtotalMinor: 100,
        },
      ],
      totalSheets: 1,
      totalAmountMinor: 100,
      currency: 'INR',
      status: 'completed',
      paymentStatus: 'PAID',
      createdAt: expiredAt,
      updatedAt: expiredAt,
    });

    const leaseUntil = new Date(now.getTime() + 60_000);
    const [claimA, claimB] = await Promise.all([
      claimNextExpiredAssetForDeletion(db, 'worker_a', leaseUntil, now),
      claimNextExpiredAssetForDeletion(db, 'worker_b', leaseUntil, now),
    ]);
    const wonCount = [claimA, claimB].filter(Boolean).length;
    expect(wonCount).toBe(1);

    // While locked, manual lock acquisition is rejected
    const manualLockWhileBusy = await acquireAssetDeletionLock(
      db,
      'std_m1',
      'asset_mongo_race_1',
      'manual_1',
      leaseUntil,
      now
    );
    expect(manualLockWhileBusy).toBeNull();

    // Simulate expired lock recovery & batch completion
    const futureNow = new Date(now.getTime() + 120_000);
    expect(await releaseExpiredAssetLocks(db, futureNow)).toBe(1);
    const batch = await runDocumentCleanupBatch({
      db,
      storage,
      holderId: 'worker_recover',
      now: futureNow,
    });
    expect(batch.deleted).toBe(1);

    // Subsequent manual delete sees already deleted (no double storage delete)
    const manualAfterAuto = await deleteOrderDocumentByOperator({
      db,
      storage,
      studioId: 'std_m1',
      order: (await db.collection('orders').findOne({ orderId: 'ord_mongo_race_0001' })) as never,
      assetId: 'asset_mongo_race_1',
    });
    expect(manualAfterAuto).toEqual({
      ok: false,
      statusCode: 400,
      code: 'DOCUMENT_ALREADY_DELETED',
      message: 'Document has already been deleted.',
    });
  });
});
