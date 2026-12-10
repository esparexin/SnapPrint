import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { OrderSubmissionRequestSchema, Studio } from '@snapprint/contracts';
import { ensureIndexes } from './db.js';
import { deleteCustomerSessionAsset } from './document-lifecycle.js';
import { executeCustomerOrderSubmission } from './order-submission-helper.js';
import {
  claimSessionAssetForDeletion,
  pinPhotoAssetsForOrder,
  unpinPhotoAssetsForOrder,
} from './repositories/order-asset-admission.repository.js';
import {
  createPhotoAssetRecord,
  listDraftPhotoAssetsBySession,
} from './repositories/photo-asset.repository.js';
import { autoDispatchOrderPrintJobs } from './repositories/printer.repository.js';
import { MemoryStorageService } from './storage/storage-service.js';
import {
  createRealMongoTestContext,
  RealMongoTestContext,
  stopSharedTestMongoServer,
} from './test-mongo-helper.js';

function makeStudio(studioId: string): Studio {
  const now = new Date().toISOString();
  return {
    id: studioId,
    slug: 'mongo-isolation-studio',
    name: 'Mongo Isolation Studio',
    status: 'active',
    settings: { currency: 'INR', autoApproveOrders: false, paymentPolicy: 'pay_at_counter' },
    createdAt: now,
    updatedAt: now,
  };
}

describe('Real MongoDB: Storefront Session Isolation, Atomic Asset Locks & Dispatch', () => {
  let ctx: RealMongoTestContext | null = null;
  afterEach(async () => {
    if (ctx) {
      await ctx.cleanup();
      ctx = null;
    }
  });
  afterAll(() => stopSharedTestMongoServer());

  it('enforces concurrent order/delete atomicity, idempotent creation, and 5 independent dispatches', async () => {
    ctx = await createRealMongoTestContext();
    await ensureIndexes(ctx.db);
    const storage = new MemoryStorageService();
    const studioId = 'std_mongo_iso_1';
    const studio = makeStudio(studioId);
    const now = new Date();
    await ctx.db.collection('studios').insertOne({
      ...studio,
      createdAt: now,
      updatedAt: now,
    });
    await ctx.db.collection('studio_printers').insertOne({
      id: 'prn_mongo_iso',
      studioId,
      deviceId: 'dev_mi_1',
      name: 'HP Laser',
      driverName: 'HP',
      role: 'primary',
      isColorSupported: false,
      supportedPaperSizes: ['A4'],
      duplexSupport: 'unsupported',
      supportedDuplexSizes: [],
      status: 'online',
      isEnabled: true,
      lastSeenAt: now,
      createdAt: now,
      updatedAt: now,
    });

    // 1. Concurrent submit + delete storm across 4 assets: never produce an order pointing to a deleted file
    const sessRace = 'sess_mongo_race_1';
    for (let i = 0; i < 4; i++) {
      const assetId = `ast_mongo_race_${i}`;
      const storageKey = `studios/${studioId}/sessions/${sessRace}/${assetId}/file.pdf`;
      await storage.put(storageKey, Buffer.from(`%PDF-RACE-${i}`), 'application/pdf');
      const asset = await createPhotoAssetRecord(ctx.db, {
        assetId,
        studioId,
        sessionId: sessRace,
        originalFilename: `file-${i}.pdf`,
        mimeType: 'application/pdf',
        fileSizeBytes: 120,
        pageCount: 1,
        storageKey,
        createdAt: now.toISOString(),
      });
      await Promise.all([
        executeCustomerOrderSubmission({
          db: ctx.db,
          studio,
          sessionId: sessRace,
          payload: OrderSubmissionRequestSchema.parse({
            idempotencyKey: `idem_race_${i}`,
            items: [{ assetId }],
          }),
        }),
        deleteCustomerSessionAsset({
          db: ctx.db,
          storage,
          studioId,
          sessionId: sessRace,
          asset,
        }),
      ]);

      const orderCount = await ctx.db
        .collection('orders')
        .countDocuments({ studioId, 'items.assetId': assetId });
      const assetCount = await ctx.db
        .collection('photo_assets')
        .countDocuments({ studioId, assetId });
      const blob = await storage.get(storageKey);
      if (orderCount > 0) {
        expect(orderCount).toBe(1);
        expect(assetCount).toBe(1);
        expect(blob).not.toBeNull();
      } else {
        expect(assetCount).toBe(0);
        expect(blob).toBeNull();
      }
    }

    // 2. Explicit pin lock verification on real MongoDB findOneAndDelete + concurrent duplicate idempotency
    const sessPin = 'sess_mongo_pin_1';
    const pinnedAssetId = 'ast_mongo_pinned_1';
    const pinnedKey = `studios/${studioId}/sessions/${sessPin}/${pinnedAssetId}/pinned.pdf`;
    await storage.put(pinnedKey, Buffer.from('%PDF-PIN'), 'application/pdf');
    await createPhotoAssetRecord(ctx.db, {
      assetId: pinnedAssetId,
      studioId,
      sessionId: sessPin,
      originalFilename: 'pinned.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 120,
      pageCount: 1,
      storageKey: pinnedKey,
      createdAt: now.toISOString(),
    });
    expect(await pinPhotoAssetsForOrder(ctx.db, studioId, sessPin, [pinnedAssetId])).toBe(true);
    expect(
      (await claimSessionAssetForDeletion(ctx.db, studioId, sessPin, pinnedAssetId)).status
    ).toBe('busy');
    await unpinPhotoAssetsForOrder(ctx.db, studioId, sessPin, [pinnedAssetId]);

    const [dupA, dupB] = await Promise.all([
      executeCustomerOrderSubmission({
        db: ctx.db,
        studio,
        sessionId: sessPin,
        payload: OrderSubmissionRequestSchema.parse({
          idempotencyKey: 'idem_mongo_dup',
          items: [{ assetId: pinnedAssetId }],
        }),
      }),
      executeCustomerOrderSubmission({
        db: ctx.db,
        studio,
        sessionId: sessPin,
        payload: OrderSubmissionRequestSchema.parse({
          idempotencyKey: 'idem_mongo_dup',
          items: [{ assetId: pinnedAssetId }],
        }),
      }),
    ]);
    expect(dupA.ok && dupB.ok).toBe(true);
    if (dupA.ok && dupB.ok) {
      expect(dupA.order.orderId).toBe(dupB.order.orderId);
      expect([dupA.status, dupB.status].sort()).toEqual([200, 201]);
    }
    const conflict = await executeCustomerOrderSubmission({
      db: ctx.db,
      studio,
      sessionId: sessPin,
      payload: OrderSubmissionRequestSchema.parse({
        idempotencyKey: 'idem_mongo_dup',
        items: [{ assetId: pinnedAssetId, copies: 3 }],
      }),
    });
    expect(conflict.ok).toBe(false);
    if (!conflict.ok) expect(conflict.code).toBe('IDEMPOTENCY_CONFLICT');
    expect(await listDraftPhotoAssetsBySession(ctx.db, studioId, sessPin)).toEqual([]);

    // 3. Five consecutive paid independent orders -> 5 print jobs; earlier unpaid order stays unprinted
    for (let i = 1; i <= 5; i++) {
      const sId = `sess_mongo_five_${i}`;
      const aId = `ast_mongo_five_${i}`;
      const sk = `studios/${studioId}/sessions/${sId}/${aId}/one.pdf`;
      await storage.put(sk, Buffer.from(`%PDF-${i}`), 'application/pdf');
      await createPhotoAssetRecord(ctx.db, {
        assetId: aId,
        studioId,
        sessionId: sId,
        originalFilename: `one-${i}.pdf`,
        mimeType: 'application/pdf',
        fileSizeBytes: 100,
        pageCount: 1,
        storageKey: sk,
        createdAt: now.toISOString(),
      });
      const sub = await executeCustomerOrderSubmission({
        db: ctx.db,
        studio,
        sessionId: sId,
        payload: OrderSubmissionRequestSchema.parse({
          idempotencyKey: `idem_five_${i}`,
          items: [{ assetId: aId, copies: 1 }],
        }),
      });
      expect(sub.ok).toBe(true);
      if (sub.ok) {
        await ctx.db
          .collection('orders')
          .updateOne(
            { studioId, orderId: sub.order.orderId },
            { $set: { paymentStatus: 'PAID', paidAmountMinor: sub.order.totalAmountMinor } }
          );
        const jobs = await autoDispatchOrderPrintJobs(ctx.db, studioId, sub.order.orderId);
        expect(jobs).toHaveLength(1);
      }
    }
    expect(await ctx.db.collection('print_jobs').countDocuments({ studioId })).toBe(5);
  });
});
