import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { ensureIndexes } from '../db.js';
import { PRINT_JOBS_ARCHIVE_COLLECTION, runMigrations, SCHEMA_MIGRATIONS } from './index.js';
import {
  assertSafeTestMongoUri,
  createRealMongoTestContext,
  RealMongoTestContext,
  stopSharedTestMongoServer,
} from '../test-mongo-helper.js';

describe('Real MongoDB: Print Job Uniqueness Migration & Startup Safety', () => {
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

  it('rejects unsafe production or Atlas test URIs', () => {
    expect(() =>
      assertSafeTestMongoUri('mongodb+srv://user:pass@cluster.mongodb.net/snapprint', 'snapprint')
    ).toThrow(/SAFETY_ABORT/);
    expect(() => assertSafeTestMongoUri('mongodb://127.0.0.1:27017', 'snapprint')).toThrow(
      /SAFETY_ABORT/
    );
  });

  it('reproduces ensureIndexes E11000 failure on historical duplicates, dry-runs cleanly, reconciles idempotently, and verifies startup', async () => {
    ctx = await createRealMongoTestContext();
    const { db, client } = ctx;
    const t0 = new Date('2026-11-30T11:57:59.047Z');
    const t1 = new Date('2026-11-30T11:57:59.463Z');
    const t2 = new Date('2026-12-02T03:33:35.113Z');
    const t3 = new Date('2026-12-02T03:33:35.311Z');

    await db.collection('orders').insertMany([
      {
        orderId: 'ord_hist_1',
        orderNumber: 'ORD-H1',
        studioId: 'std_1',
        sessionId: 'sess_1',
        idempotencyKey: 'idem_1',
        items: [{ assetId: 'ast_1' }],
        totalSheets: 1,
        totalAmountMinor: 500,
        currency: 'INR',
        status: 'ready',
        paymentStatus: 'PAID',
        paidAmountMinor: 500,
        createdAt: t0,
        updatedAt: t0,
      },
      {
        orderId: 'ord_hist_partial',
        orderNumber: 'ORD-H2',
        studioId: 'std_2',
        sessionId: 'sess_2',
        idempotencyKey: 'idem_2',
        items: [{ assetId: 'ast_2a' }, { assetId: 'ast_2b' }],
        totalSheets: 2,
        totalAmountMinor: 1000,
        currency: 'INR',
        status: 'processing',
        paymentStatus: 'PAID',
        paidAmountMinor: 1000,
        createdAt: t2,
        updatedAt: t2,
      },
    ]);

    const base = {
      targetPrinterId: 'prn_1',
      printerName: 'P1',
      colorMode: 'bw',
      paperSize: 'A4',
      sides: 'single',
      copies: 1,
    };
    await db.collection('print_jobs').insertMany([
      {
        ...base,
        jobId: 'job_c1',
        studioId: 'std_1',
        orderId: 'ord_hist_1',
        itemId: 'item_1',
        assetId: 'ast_1',
        filename: 'a.pdf',
        status: 'completed',
        createdAt: t0,
        updatedAt: t0,
        completedAt: new Date('2026-11-30T11:58:07.600Z'),
      },
      {
        ...base,
        jobId: 'job_c2',
        studioId: 'std_1',
        orderId: 'ord_hist_1',
        itemId: 'item_1',
        assetId: 'ast_1',
        filename: 'a.pdf',
        status: 'completed',
        createdAt: t1,
        updatedAt: t1,
        completedAt: new Date('2026-11-30T11:58:19.165Z'),
      },
      {
        ...base,
        jobId: 'job_f1',
        studioId: 'std_2',
        orderId: 'ord_hist_partial',
        itemId: 'item_1',
        assetId: 'ast_2a',
        filename: 'b.pdf',
        status: 'failed',
        errorMessage: 'Earlier error',
        createdAt: t2,
        updatedAt: new Date('2026-12-02T03:33:42.445Z'),
      },
      {
        ...base,
        jobId: 'job_f2',
        studioId: 'std_2',
        orderId: 'ord_hist_partial',
        itemId: 'item_1',
        assetId: 'ast_2a',
        filename: 'b.pdf',
        status: 'failed',
        errorMessage: 'Latest diagnostic error',
        createdAt: t3,
        updatedAt: new Date('2026-12-02T03:33:45.240Z'),
      },
    ]);

    // 1. Real startup ensureIndexes MUST fail before migration
    await expect(ensureIndexes(db)).rejects.toThrow(/E11000|duplicate key/i);

    // 2. Execute without backup confirmation MUST refuse
    await expect(runMigrations(db, SCHEMA_MIGRATIONS, { execute: true, client })).rejects.toThrow(
      /BACKUP_CONFIRMATION_REQUIRED/
    );

    // 3. Dry-run reads 2 duplicate groups and performs zero mutations
    const dryRun = await runMigrations(db, SCHEMA_MIGRATIONS, { execute: false, client });
    expect(dryRun[0]!.action).toBe('pending');
    expect(dryRun[0]!.plan.summary.duplicateGroupCount).toBe(2);
    expect(await db.collection('print_jobs').countDocuments({})).toBe(4);
    expect(await db.collection(PRINT_JOBS_ARCHIVE_COLLECTION).countDocuments({})).toBe(0);

    // 4. Execute reconciles deterministically & preserves complete vs partial order markers
    const execRes = await runMigrations(db, SCHEMA_MIGRATIONS, {
      execute: true,
      backupConfirmed: true,
      client,
    });
    expect(execRes[0]!.action).toBe('applied');
    expect(execRes[0]!.verification?.ok).toBe(true);
    expect(await db.collection('print_jobs').countDocuments({})).toBe(2);

    const remaining = await db
      .collection('print_jobs')
      .find({}, { projection: { _id: 0 } })
      .toArray();
    expect(remaining.map((r) => r.jobId).sort()).toEqual(['job_c1', 'job_f2']);

    const archived = await db
      .collection(PRINT_JOBS_ARCHIVE_COLLECTION)
      .find({}, { projection: { _id: 0 } })
      .toArray();
    expect(archived.map((a) => a.jobId).sort()).toEqual(['job_c2', 'job_f1']);

    const completeOrd = await db.collection('orders').findOne({ orderId: 'ord_hist_1' });
    const partialOrd = await db.collection('orders').findOne({ orderId: 'ord_hist_partial' });
    expect(completeOrd?.jobsDispatchedAt).toBeInstanceOf(Date);
    expect(partialOrd?.jobsDispatchedAt).toBeUndefined();

    // 5. Startup ensureIndexes succeeds & subsequent duplicate insert fails with E11000
    await expect(ensureIndexes(db)).resolves.toBeUndefined();
    await expect(
      db.collection('print_jobs').insertOne({
        jobId: 'job_dup_blocked',
        studioId: 'std_1',
        orderId: 'ord_hist_1',
        itemId: 'item_1',
        status: 'pending',
        createdAt: new Date(),
        updatedAt: new Date(),
      })
    ).rejects.toThrow(/E11000|duplicate key/i);

    // 6. Repeated execution is an idempotent no-op
    const rerun = await runMigrations(db, SCHEMA_MIGRATIONS, {
      execute: true,
      backupConfirmed: true,
      client,
    });
    expect(rerun[0]!.action).toBe('already_applied');
  }, 30_000);
});
