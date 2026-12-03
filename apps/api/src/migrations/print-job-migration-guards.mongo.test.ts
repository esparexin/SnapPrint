import { afterAll, afterEach, describe, expect, it } from 'vitest';
import {
  createRealMongoTestContext,
  RealMongoTestContext,
  stopSharedTestMongoServer,
} from '../test-mongo-helper.js';
import {
  MIGRATION_LOCKS_COLLECTION,
  PRINT_JOB_UNIQUENESS_MIGRATION_ID,
  runMigrations,
  SCHEMA_MIGRATIONS,
  SCHEMA_MIGRATIONS_COLLECTION,
} from './index.js';

describe('Real MongoDB: Migration Guards, Interrupted Recovery & Locks', () => {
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

  it('recovers interrupted migrations, blocks active leases and null keys, and enforces migration lock', async () => {
    ctx = await createRealMongoTestContext();
    const { db, client } = ctx;
    const now = new Date();

    // Concurrent migration lock blocks overlapping runs
    await db.collection(MIGRATION_LOCKS_COLLECTION).insertOne({
      lockId: 'schema_migration',
      holderId: 'other_worker',
      migrationId: 'batch',
      acquiredAt: now,
      expiresAt: new Date(now.getTime() + 60_000),
    });
    await expect(
      runMigrations(db, SCHEMA_MIGRATIONS, { execute: true, backupConfirmed: true, client })
    ).rejects.toThrow(/CONCURRENT_MIGRATION_IN_PROGRESS/);
    await db.collection(MIGRATION_LOCKS_COLLECTION).deleteMany({});

    // Interrupted migration state + active unexpired lease blocker
    await db.collection(SCHEMA_MIGRATIONS_COLLECTION).insertOne({
      migrationId: PRINT_JOB_UNIQUENESS_MIGRATION_ID,
      version: '001',
      description: 'interrupted',
      status: 'in_progress',
      startedAt: now,
    });
    await db.collection('print_jobs').insertMany([
      {
        jobId: 'job_act_1',
        studioId: 'std_3',
        orderId: 'ord_3',
        itemId: 'item_1',
        status: 'processing',
        leaseExpiresAt: new Date(Date.now() + 120_000),
        createdAt: now,
        updatedAt: now,
      },
      {
        jobId: 'job_act_2',
        studioId: 'std_3',
        orderId: 'ord_3',
        itemId: 'item_1',
        status: 'failed',
        createdAt: now,
        updatedAt: now,
      },
    ]);
    await expect(
      runMigrations(db, SCHEMA_MIGRATIONS, { execute: true, backupConfirmed: true, client })
    ).rejects.toThrow(/MIGRATION_BLOCKED/);

    // Once lease expires, interrupted migration resumes and completes cleanly
    await db
      .collection('print_jobs')
      .updateOne(
        { jobId: 'job_act_1' },
        { $set: { leaseExpiresAt: new Date(Date.now() - 10_000) } }
      );
    const recovered = await runMigrations(db, SCHEMA_MIGRATIONS, {
      execute: true,
      backupConfirmed: true,
      client,
    });
    expect(recovered[0]!.action).toBe('recovered');
    expect(await db.collection('print_jobs').countDocuments({})).toBe(1);

    // Null key blocker check in check-only mode
    await db.collection('print_jobs').insertOne({
      jobId: 'job_null_item',
      studioId: 'std_4',
      orderId: 'ord_4',
      itemId: null,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    });
    const checkNull = await runMigrations(db, SCHEMA_MIGRATIONS, { checkOnly: true, client });
    expect(checkNull[0]!.action).toBe('blocked');
  }, 30_000);
});
