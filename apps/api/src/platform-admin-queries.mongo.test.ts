import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { ensureIndexes } from './db.js';
import { listPlatformStudioOptions } from './repositories/platform-admin-directory-query.repository.js';
import { listPlatformSubscriptions } from './repositories/platform-admin-subscriptions.repository.js';
import {
  getPlatformMetrics,
  listPlatformStudios,
} from './repositories/platform-admin.repository.js';
import {
  createRealMongoTestContext,
  RealMongoTestContext,
  stopSharedTestMongoServer,
} from './test-mongo-helper.js';

describe('Real MongoDB: Admin Metrics, Directory, Studio Options & Subscription Queries', () => {
  let ctx: RealMongoTestContext | null = null;

  afterEach(async () => {
    if (ctx) {
      await ctx.cleanup();
      ctx = null;
    }
  });
  afterAll(() => stopSharedTestMongoServer());

  it('creates new compound indexes and executes aggregation, pending_onboarding, options skip/search, and subscriptions pagination', async () => {
    ctx = await createRealMongoTestContext('snapprint_test_admin');
    await ensureIndexes(ctx.db);

    const studioIndexes = await ctx.db.collection('studios').indexes();
    expect(studioIndexes.some((i) => i.name === 'idx_studio_status_created_id')).toBe(true);

    const t0 = new Date('2026-12-01T00:00:00.000Z');
    const t1 = new Date('2026-12-10T00:00:00.000Z');
    await ctx.db.collection('studios').insertMany([
      {
        id: 'std_m1',
        slug: 'alpha-print',
        name: 'Alpha Print',
        status: 'active',
        createdAt: t0,
        updatedAt: t0,
      },
      {
        id: 'std_m2',
        slug: 'beta-onboard',
        name: 'Beta Onboard',
        status: 'onboarding',
        createdAt: t1,
        updatedAt: t1,
      },
      {
        id: 'std_m3',
        slug: 'gamma-review',
        name: 'Gamma Review',
        status: 'pending_review',
        createdAt: t1,
        updatedAt: t1,
      },
      {
        id: 'std_m4',
        slug: 'delta-susp',
        name: 'Delta Suspended',
        status: 'suspended',
        createdAt: t0,
        updatedAt: t0,
      },
    ]);
    await ctx.db.collection('subscriptions').insertMany([
      {
        studioId: 'std_m1',
        plan: 'quarterly',
        status: 'active',
        startsAt: t0,
        expiresAt: new Date(Date.now() + 86_400_000 * 30),
      },
      {
        studioId: 'std_m4',
        plan: 'free',
        status: 'expired',
        startsAt: t0,
        expiresAt: new Date(Date.now() - 86_400_000),
      },
    ]);
    await ctx.db.collection('payments').insertOne({
      studioId: 'std_m1',
      paymentId: 'pay_m1',
      orderId: 'ord_m1',
      status: 'SUCCEEDED',
      amountMinor: 15500,
      createdAt: t1,
    });

    const metrics = await getPlatformMetrics(ctx.db);
    expect(metrics).toMatchObject({
      totalStudios: 4,
      activeStudios: 1,
      onboardingStudios: 2,
      suspendedStudios: 1,
      totalPaidVolumeMinor: 15500,
    });

    const pendingDir = await listPlatformStudios(ctx.db, {
      status: 'pending_onboarding',
      limit: 10,
      skip: 0,
    });
    expect(pendingDir.total).toBe(2);
    expect(pendingDir.studios.map((s) => s.id).sort()).toEqual(['std_m2', 'std_m3']);

    const pagedOpts = await listPlatformStudioOptions(ctx.db, { limit: 2, skip: 2 });
    expect(pagedOpts.total).toBe(4);
    expect(pagedOpts.studios.map((s) => s.id)).toEqual(['std_m4', 'std_m3']);

    const searchOpts = await listPlatformStudioOptions(ctx.db, {
      search: 'gamma-review',
      limit: 2,
    });
    expect(searchOpts.total).toBe(1);
    expect(searchOpts.studios[0]?.id).toBe('std_m3');

    const subs = await listPlatformSubscriptions(ctx.db, { filter: 'expired', limit: 10, skip: 0 });
    expect(subs.total).toBe(1);
    expect(subs.counts).toMatchObject({ total: 4, paid: 1, expired: 1, none: 2 });
    expect(subs.studios[0]?.id).toBe('std_m4');
  });
});
