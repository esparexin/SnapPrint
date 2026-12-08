import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { ensureIndexes } from '../db.js';
import {
  createRealMongoTestContext,
  RealMongoTestContext,
  stopSharedTestMongoServer,
} from '../test-mongo-helper.js';
import {
  createOperatorSession,
  findActiveOperatorSession,
  OPERATOR_SESSIONS_COLLECTION,
  renewOperatorSession,
  revokeOperatorSession,
} from './operator-session.repository.js';

describe('Real MongoDB: Operator Session Concurrency, TTL & Revocation Races', () => {
  let ctx: RealMongoTestContext | null = null;
  afterEach(async () => {
    if (ctx) {
      await ctx.cleanup();
      ctx = null;
    }
  });
  afterAll(() => stopSharedTestMongoServer());

  it('creates unique and TTL indexes and enforces single winner on concurrent renewOperatorSession calls', async () => {
    ctx = await createRealMongoTestContext('snapprint_test_op_session_concurrent');
    await ensureIndexes(ctx.db);

    const indexes = await ctx.db.collection(OPERATOR_SESSIONS_COLLECTION).indexes();
    expect(indexes.some((i) => i.name === 'uid_operator_session_id' && i.unique)).toBe(true);
    expect(
      indexes.some((i) => i.name === 'ttl_operator_session_expiry' && i.expireAfterSeconds === 0)
    ).toBe(true);

    const start = new Date('2026-01-01T00:00:00.000Z');
    const absExp = new Date('2026-04-01T00:00:00.000Z');
    const sessionId = 'real_mongo_sess_1234567890';
    await createOperatorSession(ctx.db, {
      sessionId,
      userId: 'usr_real_1',
      status: 'active',
      createdAt: start.toISOString(),
      expiresAt: new Date('2026-01-31T00:00:00.000Z').toISOString(),
      absoluteExpiresAt: absExp.toISOString(),
      lastActiveAt: start.toISOString(),
    });

    const t7h = new Date('2026-01-01T07:00:00.000Z');
    const thresholdBefore = new Date(t7h.getTime() - 6 * 3600 * 1000);
    const nextExp = new Date(t7h.getTime() + 30 * 86400 * 1000);

    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        renewOperatorSession(ctx!.db, {
          sessionId,
          now: t7h,
          nextExpiresAt: nextExp,
          effectiveAbsoluteExpiresAt: absExp,
          renewThresholdBefore: thresholdBefore,
          includeLastActiveUpdate: true,
        })
      )
    );

    const winners = results.filter((r) => r !== null);
    expect(winners).toHaveLength(1);
    expect(winners[0]!.expiresAt).toBe(nextExp.toISOString());
  });

  it('prevents concurrent renewal from reviving a revoked session and honors legacy 24h docs', async () => {
    ctx = await createRealMongoTestContext('snapprint_test_op_session_revoke');
    await ensureIndexes(ctx.db);

    const start = new Date('2026-01-01T00:00:00.000Z');
    const sessionId = 'real_mongo_sess_rev_123456';
    await createOperatorSession(ctx.db, {
      sessionId,
      userId: 'usr_real_2',
      status: 'active',
      createdAt: start.toISOString(),
      expiresAt: new Date('2026-01-31T00:00:00.000Z').toISOString(),
      absoluteExpiresAt: new Date('2026-04-01T00:00:00.000Z').toISOString(),
      lastActiveAt: start.toISOString(),
    });

    expect(await revokeOperatorSession(ctx.db, sessionId, 'usr_real_2')).toBe(true);
    const t8h = new Date('2026-01-01T08:00:00.000Z');
    const reviveAttempt = await renewOperatorSession(ctx.db, {
      sessionId,
      now: t8h,
      nextExpiresAt: new Date(t8h.getTime() + 30 * 86400 * 1000),
      effectiveAbsoluteExpiresAt: new Date('2026-04-01T00:00:00.000Z'),
      includeLastActiveUpdate: true,
    });
    expect(reviveAttempt).toBeNull();
    expect(await findActiveOperatorSession(ctx.db, sessionId, t8h)).toBeNull();

    // Legacy 24h doc without absoluteExpiresAt field
    const legacyId = 'real_mongo_legacy_24h_1234';
    await createOperatorSession(ctx.db, {
      sessionId: legacyId,
      userId: 'usr_real_2',
      status: 'active',
      createdAt: start.toISOString(),
      expiresAt: new Date('2026-01-02T00:00:00.000Z').toISOString(),
      lastActiveAt: start.toISOString(),
    });
    const legacyOk = await findActiveOperatorSession(
      ctx.db,
      legacyId,
      new Date('2026-01-01T12:00:00.000Z')
    );
    expect(legacyOk).not.toBeNull();
    expect(legacyOk?.absoluteExpiresAt).toBeUndefined();
  });
});
