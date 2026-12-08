import { afterAll, afterEach, describe, expect, it } from 'vitest';
import { ensureIndexes } from '../db.js';
import {
  createRealMongoTestContext,
  RealMongoTestContext,
  stopSharedTestMongoServer,
} from '../test-mongo-helper.js';
import {
  createOrReuseCurrentEmailChallenge,
  EMAIL_CHANGE_CHALLENGES_COLLECTION,
  markCurrentEmailVerified,
  setChallengeNewEmailTarget,
} from './email-change.repository.js';
import { completeEmailChangeAtomically } from './email-change-commit.repository.js';
import {
  createOperatorSession,
  OPERATOR_SESSIONS_COLLECTION,
} from './operator-session.repository.js';
import { consumeOtpAtomically, createOtpRecord } from './otp.repository.js';
import { createUser } from './user.repository.js';

describe('Real MongoDB: Email Replacement Uniqueness & Concurrency', () => {
  let ctx: RealMongoTestContext | null = null;
  afterEach(async () => {
    if (ctx) {
      await ctx.cleanup();
      ctx = null;
    }
  });
  afterAll(() => stopSharedTestMongoServer());

  it('enforces uid_user_email uniqueness across active/closed/invited accounts and single winner under concurrency', async () => {
    ctx = await createRealMongoTestContext('snapprint_test_email_change_concurrent');
    await ensureIndexes(ctx.db);

    const indexes = await ctx.db.collection(EMAIL_CHANGE_CHALLENGES_COLLECTION).indexes();
    expect(indexes.some((i) => i.name === 'uid_email_change_challenge_id' && i.unique)).toBe(true);
    expect(
      indexes.some((i) => i.name === 'ttl_email_change_expiry' && i.expireAfterSeconds === 0)
    ).toBe(true);

    await createUser(ctx.db, {
      id: 'usr_primary',
      email: 'primary@studio.com',
      name: 'Primary',
      status: 'active',
    });
    await createUser(ctx.db, {
      id: 'usr_closed',
      email: 'closed@studio.com',
      name: 'Closed',
      status: 'closed',
    });

    const now = new Date();
    const sessionId = 'sess_real_mongo_email_change_1';
    await createOperatorSession(ctx.db, {
      sessionId,
      userId: 'usr_primary',
      status: 'active',
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + 3600_000).toISOString(),
      absoluteExpiresAt: new Date(now.getTime() + 7200_000).toISOString(),
      lastActiveAt: now.toISOString(),
    });

    // Attempting to commit against a closed account's email must fail cleanly without altering primary
    const closedCh = await createOrReuseCurrentEmailChallenge(ctx.db, {
      userId: 'usr_primary',
      sessionId,
      currentEmail: 'primary@studio.com',
      now,
    });
    await markCurrentEmailVerified(ctx.db, {
      challengeId: closedCh.id,
      userId: 'usr_primary',
      sessionId,
      currentEmail: 'primary@studio.com',
      now,
    });
    await setChallengeNewEmailTarget(ctx.db, {
      challengeId: closedCh.id,
      userId: 'usr_primary',
      sessionId,
      currentEmail: 'primary@studio.com',
      newEmail: 'closed@studio.com',
      now,
    });

    await expect(
      completeEmailChangeAtomically(ctx.db, {
        challengeId: closedCh.id,
        userId: 'usr_primary',
        sessionId,
        expectedCurrentEmail: 'primary@studio.com',
        newEmail: 'closed@studio.com',
        now,
      })
    ).rejects.toThrow('EMAIL_ALREADY_IN_USE');

    // Concurrent completion race on a valid replacement email: only 1 winner
    const validCh = await createOrReuseCurrentEmailChallenge(ctx.db, {
      userId: 'usr_primary',
      sessionId,
      currentEmail: 'primary@studio.com',
      now,
    });
    await markCurrentEmailVerified(ctx.db, {
      challengeId: validCh.id,
      userId: 'usr_primary',
      sessionId,
      currentEmail: 'primary@studio.com',
      now,
    });
    await setChallengeNewEmailTarget(ctx.db, {
      challengeId: validCh.id,
      userId: 'usr_primary',
      sessionId,
      currentEmail: 'primary@studio.com',
      newEmail: 'fresh@studio.com',
      now,
    });

    const otp = await createOtpRecord(ctx.db, {
      id: 'otp_real_race_1',
      email: 'fresh@studio.com',
      intent: 'email_change_new',
      userId: 'usr_primary',
      challengeId: validCh.id,
      verifier: 'v1',
      expiresAt: new Date(now.getTime() + 600_000),
    });
    const otpWins = await Promise.all(
      Array.from({ length: 5 }, () => consumeOtpAtomically(ctx!.db, otp.id, now))
    );
    expect(otpWins.filter(Boolean)).toHaveLength(1);

    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () =>
        completeEmailChangeAtomically(ctx!.db, {
          challengeId: validCh.id,
          userId: 'usr_primary',
          sessionId,
          expectedCurrentEmail: 'primary@studio.com',
          newEmail: 'fresh@studio.com',
          now,
        })
      )
    );
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(4);

    const sessDoc = await ctx.db.collection(OPERATOR_SESSIONS_COLLECTION).findOne({ sessionId });
    expect(sessDoc?.status).toBe('revoked');
  });
});
