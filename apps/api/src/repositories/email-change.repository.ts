import { randomBytes } from 'node:crypto';
import { Db } from 'mongodb';
import { EmailChangeChallengeStatus } from '@snapprint/contracts';
import { EMAIL_CHANGE_CHALLENGE_TTL_MINUTES } from '@snapprint/domain';
import { EMAIL_OTPS_COLLECTION, EmailOtpDocument } from './otp.repository.js';
import { USERS_COLLECTION, UserDocument } from './user.repository.js';

export const EMAIL_CHANGE_CHALLENGES_COLLECTION = 'email_change_challenges';

export interface EmailChangeChallengeDocument {
  id: string;
  userId: string;
  sessionId: string;
  currentEmail: string;
  newEmail: string | null;
  status: EmailChangeChallengeStatus;
  currentVerifiedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  expiresAt: Date;
}

export async function findActiveUserDocById(db: Db, userId: string): Promise<UserDocument | null> {
  return db
    .collection<UserDocument>(USERS_COLLECTION)
    .findOne({ id: userId }, { projection: { passwordHash: 0, _id: 0 } });
}

/**
 * Checks canonical global email uniqueness across ALL user statuses
 * (active, suspended, invited, deleted, closed) matching uid_user_email.
 */
export async function checkCanonicalEmailConflict(
  db: Db,
  candidateEmail: string,
  excludeUserId: string
): Promise<boolean> {
  const normalized = candidateEmail.trim().toLowerCase();
  const existing = await db
    .collection<UserDocument>(USERS_COLLECTION)
    .findOne({ email: normalized, id: { $ne: excludeUserId } }, { projection: { _id: 0, id: 1 } });
  return Boolean(existing);
}

export async function createOrReuseCurrentEmailChallenge(
  db: Db,
  params: { userId: string; sessionId: string; currentEmail: string; now?: Date }
): Promise<EmailChangeChallengeDocument> {
  const now = params.now ?? new Date();
  const normalizedCurrent = params.currentEmail.trim().toLowerCase();
  const expiresAt = new Date(now.getTime() + EMAIL_CHANGE_CHALLENGE_TTL_MINUTES * 60 * 1000);

  const existing = await db
    .collection<EmailChangeChallengeDocument>(EMAIL_CHANGE_CHALLENGES_COLLECTION)
    .findOne(
      {
        userId: params.userId,
        sessionId: params.sessionId,
        currentEmail: normalizedCurrent,
        status: 'awaiting_current_otp',
        expiresAt: { $gt: now },
      },
      { projection: { _id: 0 } }
    );

  if (existing) {
    const refreshed = await db
      .collection<EmailChangeChallengeDocument>(EMAIL_CHANGE_CHALLENGES_COLLECTION)
      .findOneAndUpdate(
        { id: existing.id, userId: params.userId, status: 'awaiting_current_otp' },
        { $set: { expiresAt, updatedAt: now } },
        { returnDocument: 'after', projection: { _id: 0 } }
      );
    if (refreshed) return refreshed;
  }

  await db.collection<EmailChangeChallengeDocument>(EMAIL_CHANGE_CHALLENGES_COLLECTION).updateMany(
    {
      userId: params.userId,
      status: { $in: ['awaiting_current_otp', 'current_verified', 'awaiting_new_otp'] },
    },
    { $set: { status: 'cancelled', updatedAt: now } }
  );

  const doc: EmailChangeChallengeDocument = {
    id: `ech_${randomBytes(12).toString('hex')}`,
    userId: params.userId,
    sessionId: params.sessionId,
    currentEmail: normalizedCurrent,
    newEmail: null,
    status: 'awaiting_current_otp',
    currentVerifiedAt: null,
    completedAt: null,
    createdAt: now,
    updatedAt: now,
    expiresAt,
  };
  await db
    .collection<EmailChangeChallengeDocument>(EMAIL_CHANGE_CHALLENGES_COLLECTION)
    .insertOne(doc);
  return doc;
}

export async function findEmailChangeChallenge(
  db: Db,
  challengeId: string,
  userId: string,
  sessionId: string
): Promise<EmailChangeChallengeDocument | null> {
  return db
    .collection<EmailChangeChallengeDocument>(EMAIL_CHANGE_CHALLENGES_COLLECTION)
    .findOne({ id: challengeId, userId, sessionId }, { projection: { _id: 0 } });
}

export async function markCurrentEmailVerified(
  db: Db,
  params: {
    challengeId: string;
    userId: string;
    sessionId: string;
    currentEmail: string;
    now: Date;
  }
): Promise<EmailChangeChallengeDocument | null> {
  return db
    .collection<EmailChangeChallengeDocument>(EMAIL_CHANGE_CHALLENGES_COLLECTION)
    .findOneAndUpdate(
      {
        id: params.challengeId,
        userId: params.userId,
        sessionId: params.sessionId,
        currentEmail: params.currentEmail.trim().toLowerCase(),
        status: 'awaiting_current_otp',
        expiresAt: { $gt: params.now },
      },
      {
        $set: { status: 'current_verified', currentVerifiedAt: params.now, updatedAt: params.now },
      },
      { returnDocument: 'after', projection: { _id: 0 } }
    );
}

export async function setChallengeNewEmailTarget(
  db: Db,
  params: {
    challengeId: string;
    userId: string;
    sessionId: string;
    currentEmail: string;
    newEmail: string;
    now: Date;
  }
): Promise<EmailChangeChallengeDocument | null> {
  const nextExpiry = new Date(
    params.now.getTime() + EMAIL_CHANGE_CHALLENGE_TTL_MINUTES * 60 * 1000
  );
  return db
    .collection<EmailChangeChallengeDocument>(EMAIL_CHANGE_CHALLENGES_COLLECTION)
    .findOneAndUpdate(
      {
        id: params.challengeId,
        userId: params.userId,
        sessionId: params.sessionId,
        currentEmail: params.currentEmail.trim().toLowerCase(),
        status: { $in: ['current_verified', 'awaiting_new_otp'] },
        expiresAt: { $gt: params.now },
      },
      {
        $set: {
          newEmail: params.newEmail.trim().toLowerCase(),
          status: 'awaiting_new_otp',
          expiresAt: nextExpiry,
          updatedAt: params.now,
        },
      },
      { returnDocument: 'after', projection: { _id: 0 } }
    );
}

export async function invalidateChallengeOtps(
  db: Db,
  challengeId: string,
  userId?: string,
  emails?: string[]
): Promise<void> {
  const normalizedEmails = (emails ?? []).map((e) => e.trim().toLowerCase()).filter(Boolean);
  const orFilters: Record<string, unknown>[] = [{ challengeId }];
  if (userId) orFilters.push({ userId });
  if (normalizedEmails.length > 0) {
    orFilters.push({
      email: { $in: normalizedEmails },
      intent: { $in: ['owner_login', 'email_change_current', 'email_change_new'] },
    });
  }
  await db
    .collection<EmailOtpDocument>(EMAIL_OTPS_COLLECTION)
    .updateMany({ status: 'pending', $or: orFilters }, { $set: { status: 'invalidated' } });
}

export async function cancelEmailChangeChallenge(
  db: Db,
  params: { challengeId: string; userId: string; sessionId: string; now?: Date }
): Promise<boolean> {
  const now = params.now ?? new Date();
  const res = await db
    .collection<EmailChangeChallengeDocument>(EMAIL_CHANGE_CHALLENGES_COLLECTION)
    .findOneAndUpdate(
      {
        id: params.challengeId,
        userId: params.userId,
        sessionId: params.sessionId,
        status: { $in: ['awaiting_current_otp', 'current_verified', 'awaiting_new_otp'] },
      },
      { $set: { status: 'cancelled', updatedAt: now } },
      { returnDocument: 'after', projection: { _id: 0 } }
    );
  if (!res) return false;
  await invalidateChallengeOtps(db, params.challengeId);
  return true;
}
