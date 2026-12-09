import { randomBytes } from 'node:crypto';
import { Db } from 'mongodb';
import { User } from '@snapprint/contracts';
import {
  checkCanonicalEmailConflict,
  EMAIL_CHANGE_CHALLENGES_COLLECTION,
  EmailChangeChallengeDocument,
  invalidateChallengeOtps,
} from './email-change.repository.js';
import { revokeAllUserSessions } from './operator-session.repository.js';
import { AUDIT_LOGS_COLLECTION, PlatformAuditLogDocument } from './platform-admin.repository.js';
import { toPublicUser, USERS_COLLECTION, UserDocument } from './user.repository.js';

export async function recordEmailChangeAudit(
  db: Db,
  params: {
    actorId: string;
    action: string;
    targetId: string;
    reason?: string;
    metadata?: Record<string, unknown>;
  }
): Promise<void> {
  const entry: PlatformAuditLogDocument = {
    id: `audit_${Date.now()}_${randomBytes(6).toString('hex')}`,
    timestamp: new Date(),
    actorId: params.actorId,
    action: params.action,
    targetType: 'user',
    targetId: params.targetId,
    ...(params.reason ? { reason: params.reason } : {}),
    ...(params.metadata ? { metadata: params.metadata } : {}),
  };
  await db.collection(AUDIT_LOGS_COLLECTION).insertOne(entry);
}

/**
 * Atomically claims the email-change challenge, swaps users.email under uid_user_email
 * uniqueness + expectedCurrentEmail CAS filter, invalidates all pending OTPs, and
 * revokes every active session for the account.
 */
export async function completeEmailChangeAtomically(
  db: Db,
  params: {
    challengeId: string;
    userId: string;
    sessionId: string;
    expectedCurrentEmail: string;
    newEmail: string;
    now?: Date;
  }
): Promise<User> {
  const now = params.now ?? new Date();
  const currentNormalized = params.expectedCurrentEmail.trim().toLowerCase();
  const newNormalized = params.newEmail.trim().toLowerCase();

  if (await checkCanonicalEmailConflict(db, newNormalized, params.userId)) {
    throw new Error('EMAIL_ALREADY_IN_USE: This email is already associated with another account.');
  }

  const claimedChallenge = await db
    .collection<EmailChangeChallengeDocument>(EMAIL_CHANGE_CHALLENGES_COLLECTION)
    .findOneAndUpdate(
      {
        id: params.challengeId,
        userId: params.userId,
        sessionId: params.sessionId,
        currentEmail: currentNormalized,
        newEmail: newNormalized,
        status: 'awaiting_new_otp',
        expiresAt: { $gt: now },
      },
      { $set: { status: 'completed', completedAt: now, updatedAt: now } },
      { returnDocument: 'after', projection: { _id: 0 } }
    );

  if (!claimedChallenge) {
    throw new Error('EMAIL_CHANGE_CONFLICT: Verification challenge is no longer active.');
  }

  let updatedUser: UserDocument | null = null;
  try {
    updatedUser = await db
      .collection<UserDocument>(USERS_COLLECTION)
      .findOneAndUpdate(
        { id: params.userId, email: currentNormalized, status: 'active' },
        { $set: { email: newNormalized, updatedAt: now } },
        { returnDocument: 'after', projection: { passwordHash: 0, _id: 0 } }
      );
  } catch (err: unknown) {
    await db
      .collection<EmailChangeChallengeDocument>(EMAIL_CHANGE_CHALLENGES_COLLECTION)
      .updateOne(
        { id: params.challengeId },
        { $set: { status: 'cancelled', updatedAt: new Date() } }
      );
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code: number }).code === 11000
    ) {
      throw new Error(
        'EMAIL_ALREADY_IN_USE: This email is already associated with another account.'
      );
    }
    throw err;
  }

  if (!updatedUser) {
    await db
      .collection<EmailChangeChallengeDocument>(EMAIL_CHANGE_CHALLENGES_COLLECTION)
      .updateOne(
        { id: params.challengeId },
        { $set: { status: 'cancelled', updatedAt: new Date() } }
      );
    throw new Error('EMAIL_CHANGE_CONFLICT: Account state changed concurrently.');
  }

  await db.collection<EmailChangeChallengeDocument>(EMAIL_CHANGE_CHALLENGES_COLLECTION).updateMany(
    {
      userId: params.userId,
      id: { $ne: params.challengeId },
      status: { $in: ['awaiting_current_otp', 'current_verified', 'awaiting_new_otp'] },
    },
    { $set: { status: 'cancelled', updatedAt: now } }
  );
  await invalidateChallengeOtps(db, params.challengeId, params.userId, [
    currentNormalized,
    newNormalized,
  ]);
  await revokeAllUserSessions(db, params.userId);

  return toPublicUser(updatedUser);
}
