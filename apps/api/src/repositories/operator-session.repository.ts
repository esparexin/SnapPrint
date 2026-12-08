import { Db } from 'mongodb';
import {
  OperatorSession,
  OperatorSessionSchema,
  OperatorSessionStatus,
} from '@snapprint/contracts';

export const OPERATOR_SESSIONS_COLLECTION = 'operator_sessions';

export interface OperatorSessionDocument {
  sessionId: string; // Hashed session token identifier; never store raw session tokens
  userId: string;
  status: OperatorSessionStatus;
  createdAt: Date;
  expiresAt: Date;
  absoluteExpiresAt?: Date | null;
  lastActiveAt: Date;
}

const toDate = (val: string | Date): Date => (val instanceof Date ? val : new Date(val));

/**
 * Converts a validated OperatorSession contract into a MongoDB document,
 * ensuring timestamps are stored as native BSON Date objects for TTL index compatibility.
 */
export function toOperatorSessionDocument(session: OperatorSession): OperatorSessionDocument {
  const createdAtDate = toDate(session.createdAt);
  const expiresAtDate = toDate(session.expiresAt);
  const lastActiveAtDate = toDate(session.lastActiveAt);
  const absoluteExpiresAtDate = session.absoluteExpiresAt
    ? toDate(session.absoluteExpiresAt)
    : undefined;

  if (
    Number.isNaN(createdAtDate.getTime()) ||
    Number.isNaN(expiresAtDate.getTime()) ||
    Number.isNaN(lastActiveAtDate.getTime()) ||
    (absoluteExpiresAtDate !== undefined && Number.isNaN(absoluteExpiresAtDate.getTime()))
  ) {
    throw new Error('Invalid timestamp provided for operator session persistence');
  }

  return {
    sessionId: session.sessionId,
    userId: session.userId,
    status: session.status,
    createdAt: createdAtDate,
    expiresAt: expiresAtDate,
    ...(absoluteExpiresAtDate ? { absoluteExpiresAt: absoluteExpiresAtDate } : {}),
    lastActiveAt: lastActiveAtDate,
  };
}

/**
 * Converts a MongoDB document into a validated OperatorSession contract with ISO strings.
 */
export function toOperatorSessionContract(doc: OperatorSessionDocument): OperatorSession {
  return OperatorSessionSchema.parse({
    sessionId: doc.sessionId,
    userId: doc.userId,
    status: doc.status,
    createdAt: toDate(doc.createdAt).toISOString(),
    expiresAt: toDate(doc.expiresAt).toISOString(),
    ...(doc.absoluteExpiresAt
      ? { absoluteExpiresAt: toDate(doc.absoluteExpiresAt).toISOString() }
      : {}),
    lastActiveAt: toDate(doc.lastActiveAt).toISOString(),
  });
}

/**
 * Persists a new operator session in MongoDB with native BSON Date timestamps.
 */
export async function createOperatorSession(
  db: Db,
  session: OperatorSession
): Promise<OperatorSession> {
  const doc = toOperatorSessionDocument(session);
  await db.collection<OperatorSessionDocument>(OPERATOR_SESSIONS_COLLECTION).insertOne(doc);
  return toOperatorSessionContract(doc);
}

/**
 * Finds an operator session by its hashed token identifier.
 */
export async function findOperatorSessionByToken(
  db: Db,
  hashedToken: string
): Promise<OperatorSession | null> {
  const doc = await db
    .collection<OperatorSessionDocument>(OPERATOR_SESSIONS_COLLECTION)
    .findOne({ sessionId: hashedToken }, { projection: { _id: 0 } });

  return doc ? toOperatorSessionContract(doc) : null;
}

/**
 * Finds an active operator session by hashed token, enforcing expiration at both
 * query level and application level.
 */
export async function findActiveOperatorSession(
  db: Db,
  hashedToken: string,
  now: Date = new Date()
): Promise<OperatorSession | null> {
  const doc = await db.collection<OperatorSessionDocument>(OPERATOR_SESSIONS_COLLECTION).findOne(
    {
      sessionId: hashedToken,
      status: 'active',
      expiresAt: { $gt: now },
      $or: [
        { absoluteExpiresAt: { $exists: false } },
        { absoluteExpiresAt: null },
        { absoluteExpiresAt: { $gt: now } },
      ],
    },
    { projection: { _id: 0 } }
  );

  if (!doc) return null;

  const expiresMs = toDate(doc.expiresAt).getTime();
  const absMs = doc.absoluteExpiresAt ? toDate(doc.absoluteExpiresAt).getTime() : undefined;
  if (
    doc.status !== 'active' ||
    expiresMs <= now.getTime() ||
    (absMs !== undefined && absMs <= now.getTime())
  ) {
    return null;
  }

  return toOperatorSessionContract(doc);
}

/**
 * Revokes a single operator session. Strictly verifies user ownership by requiring userId.
 */
export async function revokeOperatorSession(
  db: Db,
  sessionId: string,
  userId: string
): Promise<boolean> {
  const result = await db
    .collection<OperatorSessionDocument>(OPERATOR_SESSIONS_COLLECTION)
    .updateOne({ sessionId, userId, status: 'active' }, { $set: { status: 'revoked' } });

  return result.modifiedCount > 0;
}

/**
 * Revokes all active operator sessions for a specific user.
 */
export async function revokeAllUserSessions(db: Db, userId: string): Promise<number> {
  const result = await db
    .collection<OperatorSessionDocument>(OPERATOR_SESSIONS_COLLECTION)
    .updateMany({ userId, status: 'active' }, { $set: { status: 'revoked' } });

  return result.modifiedCount;
}

export interface RenewOperatorSessionParams {
  sessionId: string;
  now: Date;
  nextExpiresAt: Date;
  effectiveAbsoluteExpiresAt: Date;
  renewThresholdBefore?: Date;
  includeLastActiveUpdate: boolean;
}

/**
 * Atomically extends or clamps an active, unexpired operator session within its
 * absolute expiration bound. Returns null if revoked, expired, or already renewed concurrently.
 */
export async function renewOperatorSession(
  db: Db,
  params: RenewOperatorSessionParams
): Promise<OperatorSession | null> {
  const filter: Record<string, unknown> = {
    sessionId: params.sessionId,
    status: 'active',
    expiresAt: { $gt: params.now },
    $or: [
      { absoluteExpiresAt: { $exists: false } },
      { absoluteExpiresAt: null },
      { absoluteExpiresAt: { $gt: params.now } },
    ],
    ...(params.renewThresholdBefore ? { lastActiveAt: { $lte: params.renewThresholdBefore } } : {}),
  };

  const setFields: Partial<OperatorSessionDocument> = {
    expiresAt: params.nextExpiresAt,
    absoluteExpiresAt: params.effectiveAbsoluteExpiresAt,
    ...(params.includeLastActiveUpdate ? { lastActiveAt: params.now } : {}),
  };

  const doc = await db
    .collection<OperatorSessionDocument>(OPERATOR_SESSIONS_COLLECTION)
    .findOneAndUpdate(
      filter,
      { $set: setFields },
      { returnDocument: 'after', projection: { _id: 0 } }
    );

  if (!doc) return null;
  return toOperatorSessionContract(doc);
}
