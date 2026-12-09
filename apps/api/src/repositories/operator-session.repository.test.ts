import { describe, expect, it } from 'vitest';
import { Db } from 'mongodb';
import { OperatorSession } from '@snapprint/contracts';
import {
  createOperatorSession,
  findActiveOperatorSession,
  findOperatorSessionByToken,
  OperatorSessionDocument,
  renewOperatorSession,
  revokeAllUserSessions,
  revokeOperatorSession,
  toOperatorSessionContract,
  toOperatorSessionDocument,
} from './operator-session.repository.js';

function matchesOrAbsolute(s: OperatorSessionDocument, branches?: Array<Record<string, unknown>>) {
  if (!branches) return true;
  return branches.some((b) => {
    const cond = b.absoluteExpiresAt as { $exists?: boolean; $gt?: Date } | null;
    if (cond === null) return s.absoluteExpiresAt === null;
    if (cond && '$exists' in cond && cond.$exists === false)
      return s.absoluteExpiresAt === undefined;
    if (cond && '$gt' in cond && cond.$gt) {
      return Boolean(s.absoluteExpiresAt && s.absoluteExpiresAt.getTime() > cond.$gt.getTime());
    }
    return false;
  });
}

function createMockDb() {
  const store: OperatorSessionDocument[] = [];
  let queryCount = 0;

  const matches = (
    s: OperatorSessionDocument,
    filter: {
      sessionId?: string;
      userId?: string;
      status?: string;
      expiresAt?: { $gt: Date };
      lastActiveAt?: { $lte: Date };
      $or?: Array<Record<string, unknown>>;
    }
  ) => {
    if (filter.sessionId && s.sessionId !== filter.sessionId) return false;
    if (filter.userId && s.userId !== filter.userId) return false;
    if (filter.status && s.status !== filter.status) return false;
    if (filter.expiresAt?.$gt && s.expiresAt.getTime() <= filter.expiresAt.$gt.getTime())
      return false;
    if (
      filter.lastActiveAt?.$lte &&
      s.lastActiveAt.getTime() > filter.lastActiveAt.$lte.getTime()
    ) {
      return false;
    }
    return matchesOrAbsolute(s, filter.$or);
  };

  const collection = {
    async insertOne(doc: OperatorSessionDocument) {
      queryCount++;
      store.push({ ...doc });
      return { acknowledged: true, insertedId: doc.sessionId };
    },
    async findOne(filter: Parameters<typeof matches>[1]) {
      queryCount++;
      const found = store.find((s) => matches(s, filter));
      return found ? { ...found } : null;
    },
    async updateOne(
      filter: Parameters<typeof matches>[1],
      update: { $set: Partial<OperatorSessionDocument> }
    ) {
      queryCount++;
      const found = store.find((s) => matches(s, filter));
      if (!found) return { matchedCount: 0, modifiedCount: 0 };
      Object.assign(found, update.$set);
      return { matchedCount: 1, modifiedCount: 1 };
    },
    async findOneAndUpdate(
      filter: Parameters<typeof matches>[1],
      update: { $set: Partial<OperatorSessionDocument> }
    ) {
      queryCount++;
      const found = store.find((s) => matches(s, filter));
      if (!found) return null;
      Object.assign(found, update.$set);
      return { ...found };
    },
    async updateMany(
      filter: Parameters<typeof matches>[1],
      update: { $set: Partial<OperatorSessionDocument> }
    ) {
      queryCount++;
      let modified = 0;
      for (const s of store) {
        if (matches(s, filter)) {
          Object.assign(s, update.$set);
          modified++;
        }
      }
      return { matchedCount: modified, modifiedCount: modified };
    },
  };

  return {
    db: { collection: () => collection } as unknown as Db,
    store,
    getQueryCount: () => queryCount,
  };
}

describe('Operator Session Persistence & Lifecycle', () => {
  const sampleContract: OperatorSession = {
    sessionId: 'session_hashed_token_abcdef1234567890',
    userId: 'user_01h8abc1234567890123456789',
    status: 'active',
    createdAt: '2026-11-21T12:00:00.000Z',
    expiresAt: '2026-11-22T12:00:00.000Z',
    lastActiveAt: '2026-11-21T12:00:00.000Z',
  };

  it('converts ISO timestamps to BSON Dates and back cleanly, rejecting invalid timestamps', () => {
    const doc = toOperatorSessionDocument(sampleContract);
    expect(doc.createdAt).toBeInstanceOf(Date);
    expect(doc.expiresAt).toBeInstanceOf(Date);
    expect(doc.lastActiveAt).toBeInstanceOf(Date);
    expect(toOperatorSessionContract(doc).expiresAt).toBe('2026-11-22T12:00:00.000Z');
    expect(() => toOperatorSessionDocument({ ...sampleContract, expiresAt: 'not-a-date' })).toThrow(
      'Invalid timestamp provided for operator session persistence'
    );
  });

  it('creates sessions and rejects expired or revoked tokens', async () => {
    const { db, getQueryCount } = createMockDb();
    const created = await createOperatorSession(db, sampleContract);
    expect(created.sessionId).toBe(sampleContract.sessionId);
    expect(getQueryCount()).toBe(1);

    await createOperatorSession(db, {
      ...sampleContract,
      sessionId: 'session_expired_token_1234567890',
      expiresAt: new Date(Date.now() - 3600 * 1000).toISOString(),
    });
    expect(await findActiveOperatorSession(db, 'session_expired_token_1234567890')).toBeNull();

    await createOperatorSession(db, {
      ...sampleContract,
      sessionId: 'session_revoked_token_1234567890',
      status: 'revoked',
    });
    expect(await findActiveOperatorSession(db, 'session_revoked_token_1234567890')).toBeNull();
    expect((await findOperatorSessionByToken(db, 'session_revoked_token_1234567890'))?.status).toBe(
      'revoked'
    );
  });

  it('enforces user ownership on single and bulk session revocation', async () => {
    const { db, store } = createMockDb();
    await createOperatorSession(db, {
      ...sampleContract,
      sessionId: 'session_user_a_1234567',
      userId: 'user_a',
    });
    await createOperatorSession(db, {
      ...sampleContract,
      sessionId: 'session_user_a2_123456',
      userId: 'user_a',
    });
    await createOperatorSession(db, {
      ...sampleContract,
      sessionId: 'session_user_b_1234567',
      userId: 'user_b',
    });

    expect(await revokeOperatorSession(db, 'session_user_a_1234567', 'user_b')).toBe(false);
    expect(await revokeOperatorSession(db, 'session_user_a_1234567', 'user_a')).toBe(true);
    expect(store[0].status).toBe('revoked');

    expect(await revokeAllUserSessions(db, 'user_a')).toBe(1);
    expect(store[1].status).toBe('revoked');
    expect(store[2].status).toBe('active');
  });

  it('renewOperatorSession atomically extends active sessions with 6h throttle and blocks revoked sessions', async () => {
    const { db, store } = createMockDb();
    const createdAt = new Date('2026-11-21T12:00:00.000Z');
    const initialExpires = new Date('2026-12-21T12:00:00.000Z');
    const absExpires = new Date('2027-02-19T12:00:00.000Z');
    await createOperatorSession(db, {
      ...sampleContract,
      createdAt: createdAt.toISOString(),
      expiresAt: initialExpires.toISOString(),
      absoluteExpiresAt: absExpires.toISOString(),
      lastActiveAt: createdAt.toISOString(),
    });

    const earlyNow = new Date('2026-11-21T15:00:00.000Z');
    expect(
      await renewOperatorSession(db, {
        sessionId: sampleContract.sessionId,
        now: earlyNow,
        nextExpiresAt: new Date(earlyNow.getTime() + 30 * 86400 * 1000),
        effectiveAbsoluteExpiresAt: absExpires,
        renewThresholdBefore: new Date(earlyNow.getTime() - 6 * 3600 * 1000),
        includeLastActiveUpdate: true,
      })
    ).toBeNull();
    expect(store[0].expiresAt).toEqual(initialExpires);

    const eligibleNow = new Date('2026-11-21T19:00:00.000Z');
    const nextExp = new Date(eligibleNow.getTime() + 30 * 86400 * 1000);
    const renewed = await renewOperatorSession(db, {
      sessionId: sampleContract.sessionId,
      now: eligibleNow,
      nextExpiresAt: nextExp,
      effectiveAbsoluteExpiresAt: absExpires,
      renewThresholdBefore: new Date(eligibleNow.getTime() - 6 * 3600 * 1000),
      includeLastActiveUpdate: true,
    });
    expect(renewed).not.toBeNull();
    expect(store[0].lastActiveAt).toEqual(eligibleNow);
    expect(store[0].expiresAt).toEqual(nextExp);

    await revokeOperatorSession(db, sampleContract.sessionId, sampleContract.userId);
    expect(
      await renewOperatorSession(db, {
        sessionId: sampleContract.sessionId,
        now: new Date('2026-11-22T10:00:00.000Z'),
        nextExpiresAt: new Date('2026-12-22T10:00:00.000Z'),
        effectiveAbsoluteExpiresAt: absExpires,
        includeLastActiveUpdate: true,
      })
    ).toBeNull();
  });
});
