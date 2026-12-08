import { DEFAULT_OTP_TTL_MINUTES } from '@snapprint/contracts';

export const EMAIL_CHANGE_CHALLENGE_TTL_MINUTES = DEFAULT_OTP_TTL_MINUTES;

export type EmailChangeOtpIntent = 'email_change_current' | 'email_change_new';

export interface BuildEmailChangeOtpContextParams {
  intent: EmailChangeOtpIntent;
  userId: string;
  challengeId: string;
  email: string;
}

/**
 * Builds a deterministic cryptographic context string binding an email-change OTP
 * verifier to the specific account, challenge, verification step, and normalized email.
 */
export function buildEmailChangeOtpContext(params: BuildEmailChangeOtpContextParams): string {
  return [
    params.intent,
    params.userId.trim(),
    params.challengeId.trim(),
    params.email.trim().toLowerCase(),
  ].join(':');
}

/**
 * Validates that a candidate replacement email differs from the account's current email.
 */
export function validateReplacementEmail(
  currentEmail: string,
  candidateNewEmail: string
): { valid: boolean; normalizedEmail: string; code?: string; message?: string } {
  const normalizedCurrent = currentEmail.trim().toLowerCase();
  const normalizedNew = candidateNewEmail.trim().toLowerCase();

  if (!normalizedNew) {
    return {
      valid: false,
      normalizedEmail: normalizedNew,
      code: 'VALIDATION_ERROR',
      message: 'Please enter a valid replacement email address.',
    };
  }

  if (normalizedNew === normalizedCurrent) {
    return {
      valid: false,
      normalizedEmail: normalizedNew,
      code: 'SAME_EMAIL',
      message: 'New email address must be different from your current login email.',
    };
  }

  return { valid: true, normalizedEmail: normalizedNew };
}

/**
 * Masks an email address for UI and notification display without exposing the full local part.
 */
export function maskEmailAddress(email: string): string {
  const normalized = email.trim().toLowerCase();
  const atIdx = normalized.indexOf('@');
  if (atIdx <= 0) return '***';
  const local = normalized.slice(0, atIdx);
  const domain = normalized.slice(atIdx + 1);
  if (local.length <= 2) {
    return `${local[0]}***@${domain}`;
  }
  return `${local[0]}***${local[local.length - 1]}@${domain}`;
}

/**
 * Pure domain check for whether an account is currently under an active security lockout.
 */
export function isAccountLockedOut(
  user: { lockoutUntil?: Date | string | null; failedLoginAttempts?: number },
  maxFailedAttempts: number,
  now: Date = new Date()
): boolean {
  if (user.lockoutUntil) {
    const lockTime =
      user.lockoutUntil instanceof Date
        ? user.lockoutUntil.getTime()
        : new Date(user.lockoutUntil).getTime();
    if (!Number.isNaN(lockTime) && lockTime > now.getTime()) {
      return true;
    }
  }
  return !user.lockoutUntil && (user.failedLoginAttempts ?? 0) >= maxFailedAttempts;
}
