import { afterAll, afterEach, describe, expect, it } from 'vitest';
import {
  BACKFILL_DOCUMENT_RETENTION_MIGRATION_ID,
  backfillDocumentRetentionMigration,
  runMigrations,
} from './index.js';
import {
  createRealMongoTestContext,
  RealMongoTestContext,
  stopSharedTestMongoServer,
} from '../test-mongo-helper.js';

describe('Real MongoDB: Document Retention Backfill Migration (004)', () => {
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

  it('audits legacy >24h assets and affected active orders/jobs, backfills verified timestamps, and is idempotent', async () => {
    ctx = await createRealMongoTestContext();
    const { db, client } = ctx;
    const oldCreated = new Date(Date.now() - 30 * 60 * 60 * 1000);
    const freshCreated = new Date(Date.now() - 2 * 60 * 60 * 1000);

    await db.collection('photo_assets').insertMany([
      {
        assetId: 'asset_legacy_old_123456',
        studioId: 'std_mig_ret',
        sessionId: 'sess_mig_12345678',
        originalFilename: 'legacy-old.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 500,
        storageKey: 'studios/std_mig_ret/sess_mig_12345678/asset_legacy_old_123456/legacy-old.pdf',
        createdAt: oldCreated,
      },
      {
        assetId: 'asset_legacy_purged_123',
        studioId: 'std_mig_ret',
        sessionId: 'sess_mig_12345678',
        originalFilename: 'legacy-purged.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 500,
        storageKey:
          'studios/std_mig_ret/sess_mig_12345678/asset_legacy_purged_123/legacy-purged.pdf',
        createdAt: oldCreated,
      },
      {
        assetId: 'asset_legacy_fresh_1234',
        studioId: 'std_mig_ret',
        sessionId: 'sess_mig_12345678',
        originalFilename: 'legacy-fresh.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 500,
        storageKey:
          'studios/std_mig_ret/sess_mig_12345678/asset_legacy_fresh_1234/legacy-fresh.pdf',
        createdAt: freshCreated,
      },
    ]);

    await db.collection('orders').insertMany([
      {
        orderId: 'ord_legacy_active_1',
        orderNumber: 'ORD-LA1',
        studioId: 'std_mig_ret',
        sessionId: 'sess_mig_12345678',
        idempotencyKey: 'idem_la1',
        items: [{ assetId: 'asset_legacy_old_123456', filename: 'legacy-old.pdf' }],
        status: 'ready',
        createdAt: oldCreated,
        updatedAt: oldCreated,
      },
      {
        orderId: 'ord_legacy_completed_1',
        orderNumber: 'ORD-LC1',
        studioId: 'std_mig_ret',
        sessionId: 'sess_mig_12345678',
        idempotencyKey: 'idem_lc1',
        items: [
          {
            assetId: 'asset_legacy_purged_123',
            filename: 'legacy-purged.pdf',
            isDeleted: true,
            deletedAt: new Date(oldCreated.getTime() + 3600_000).toISOString(),
          },
        ],
        status: 'completed',
        createdAt: oldCreated,
        updatedAt: oldCreated,
      },
    ]);

    await db.collection('print_jobs').insertOne({
      jobId: 'job_legacy_stalled_1',
      studioId: 'std_mig_ret',
      orderId: 'ord_legacy_active_1',
      itemId: 'item_1',
      assetId: 'asset_legacy_old_123456',
      status: 'stalled',
      createdAt: oldCreated,
      updatedAt: oldCreated,
    });

    // Dry-run audit report
    const dryRun = await runMigrations(db, [backfillDocumentRetentionMigration], {});
    expect(dryRun[0]?.action).toBe('pending');
    expect(dryRun[0]?.plan.summary).toMatchObject({
      totalAssets: 3,
      assetsMissingRetention: 3,
      assetsMissingUploadTimestamp: 0,
      assetsAlreadyOlderThan24h: 2,
      affectedActiveOrders: 1,
      affectedRetryablePrintJobs: 1,
    });

    // Execute with backup confirmation
    const executed = await runMigrations(db, [backfillDocumentRetentionMigration], {
      execute: true,
      backupConfirmed: true,
      client,
    });
    expect(executed[0]?.migrationId).toBe(BACKFILL_DOCUMENT_RETENTION_MIGRATION_ID);
    expect(executed[0]?.action).toBe('applied');
    expect(executed[0]?.appliedSummary).toEqual({ backfilledActive: 2, backfilledDeleted: 1 });

    const oldAsset = await db
      .collection('photo_assets')
      .findOne({ assetId: 'asset_legacy_old_123456' });
    expect(oldAsset?.deletionStatus).toBe('active');
    expect((oldAsset?.expiresAt as Date).getTime()).toBe(
      oldCreated.getTime() + 24 * 60 * 60 * 1000
    );

    const purgedAsset = await db
      .collection('photo_assets')
      .findOne({ assetId: 'asset_legacy_purged_123' });
    expect(purgedAsset?.deletionStatus).toBe('deleted');

    // Second run is idempotent
    const secondRun = await runMigrations(db, [backfillDocumentRetentionMigration], {
      execute: true,
      backupConfirmed: true,
      client,
    });
    expect(secondRun[0]?.action).toBe('already_applied');
  });
});
