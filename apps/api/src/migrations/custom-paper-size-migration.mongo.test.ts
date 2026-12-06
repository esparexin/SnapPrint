import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { ensureIndexes } from '../db.js';
import {
  CUSTOM_PAPER_SIZE_UNIQUENESS_MIGRATION_ID,
  reconcileCustomPaperSizeUniquenessMigration,
  runMigrations,
} from './index.js';
import {
  createRealMongoTestContext,
  RealMongoTestContext,
  stopSharedTestMongoServer,
} from '../test-mongo-helper.js';

describe('Real MongoDB: Custom Paper-Size Uniqueness Migration & Guards', () => {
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

  it('reproduces ensureIndexes failure without normalizedKey, backfills cleanly, and is idempotent', async () => {
    ctx = await createRealMongoTestContext();
    const { db, client } = ctx;
    const now = new Date('2026-12-01T10:00:00.000Z');

    await db.collection('studio_paper_sizes').insertMany([
      {
        id: 'cps_hist_1',
        studioId: 'std_1',
        printerId: 'prn_1',
        name: '12x18 Poster',
        width: 12,
        height: 18,
        unit: 'in',
        isEnabled: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'cps_hist_2',
        studioId: 'std_1',
        printerId: 'prn_1',
        name: '13x19 Art',
        width: 13,
        height: 19,
        unit: 'in',
        isEnabled: true,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    await expect(ensureIndexes(db)).rejects.toMatchObject({ code: 11000 });

    const dryRun = await runMigrations(db, [reconcileCustomPaperSizeUniquenessMigration]);
    expect(dryRun[0]).toMatchObject({
      migrationId: CUSTOM_PAPER_SIZE_UNIQUENESS_MIGRATION_ID,
      action: 'pending',
    });

    const applied = await runMigrations(db, [reconcileCustomPaperSizeUniquenessMigration], {
      execute: true,
      backupConfirmed: true,
      client,
    });
    expect(applied[0]?.action).toBe('applied');
    expect(applied[0]?.verification?.ok).toBe(true);
    expect(applied[0]?.appliedSummary?.backfilledCount).toBe(2);

    await expect(ensureIndexes(db)).resolves.toBeUndefined();

    const secondRun = await runMigrations(db, [reconcileCustomPaperSizeUniquenessMigration], {
      execute: true,
      backupConfirmed: true,
      client,
    });
    expect(secondRun[0]?.action).toBe('already_applied');
  });

  it('blocks safely without deleting records when duplicate custom paper sizes have references', async () => {
    ctx = await createRealMongoTestContext();
    const { db, client } = ctx;
    const now = new Date('2026-12-01T10:00:00.000Z');

    await db.collection('studio_paper_sizes').insertMany([
      {
        id: 'cps_dup_a',
        studioId: 'std_dup',
        printerId: 'prn_dup',
        name: 'Poster 12x18',
        width: 12,
        height: 18,
        unit: 'in',
        isEnabled: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'cps_dup_b',
        studioId: 'std_dup',
        printerId: 'prn_dup',
        name: ' poster 12x18 ',
        width: 12,
        height: 18,
        unit: 'in',
        isEnabled: true,
        createdAt: now,
        updatedAt: now,
      },
    ]);
    await db.collection('studio_printers').insertOne({
      id: 'prn_dup',
      studioId: 'std_dup',
      name: 'Printer',
      driverName: 'Driver',
      role: 'primary',
      isColorSupported: true,
      supportedPaperSizes: ['A4', 'cps_dup_b'],
      status: 'online',
      isDefaultOsPrinter: true,
      lastSeenAt: now,
      createdAt: now,
      updatedAt: now,
    });
    await db.collection('orders').insertOne({
      orderId: 'ord_ref_1234567890',
      orderNumber: 'ORD-R1',
      studioId: 'std_dup',
      sessionId: 'sess_123456789012',
      idempotencyKey: 'idem_12345678',
      items: [{ paperSize: 'cps_dup_b' }],
      totalSheets: 1,
      totalAmountMinor: 500,
      currency: 'INR',
      status: 'completed',
      createdAt: now,
      updatedAt: now,
    });

    const checkRes = await runMigrations(db, [reconcileCustomPaperSizeUniquenessMigration], {
      checkOnly: true,
    });
    expect(checkRes[0]?.action).toBe('blocked');
    expect(checkRes[0]?.plan.summary).toMatchObject({
      duplicateGroupCount: 1,
      duplicateGroups: [
        {
          ids: ['cps_dup_a', 'cps_dup_b'],
          referencedIn: { printers: 1, orders: 1, printJobs: 0 },
        },
      ],
    });

    await expect(
      runMigrations(db, [reconcileCustomPaperSizeUniquenessMigration], {
        execute: true,
        backupConfirmed: true,
        client,
      })
    ).rejects.toThrow(/MIGRATION_BLOCKED/);
    expect(await db.collection('studio_paper_sizes').countDocuments({ studioId: 'std_dup' })).toBe(
      2
    );
  });
});
