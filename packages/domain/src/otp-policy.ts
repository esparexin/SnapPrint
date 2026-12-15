import { DEFAULT_OTP_TTL_MINUTES, DEFAULT_RESEND_COOLDOWN_SECONDS } from '@snapprint/contracts';

export {
  DEFAULT_OTP_TTL_MINUTES,
  DEFAULT_RESEND_COOLDOWN_SECONDS,
  OTP_LENGTH,
} from '@snapprint/contracts';
export const MAX_OTP_VERIFY_ATTEMPTS = 5;

/**
 * Calculates the expiration timestamp for an OTP.
 */
export function calculateOtpExpiry(
  createdAt: Date = new Date(),
  ttlMinutes: number = DEFAULT_OTP_TTL_MINUTES
): Date {
  return new Date(createdAt.getTime() + ttlMinutes * 60 * 1000);
}

/**
 * Determines whether an OTP expiration timestamp has passed.
 */
export function isOtpExpired(expiresAt: Date | string, now: Date = new Date()): boolean {
  const expiryTime =
    expiresAt instanceof Date ? expiresAt.getTime() : new Date(expiresAt).getTime();
  if (Number.isNaN(expiryTime)) {
    return true;
  }
  return now.getTime() >= expiryTime;
}

/**
 * Determines whether a resend cooldown period is still active.
 */
export function isCooldownActive(
  lastSentAt: Date | string,
  cooldownSeconds: number = DEFAULT_RESEND_COOLDOWN_SECONDS,
  now: Date = new Date()
): boolean {
  const sentTime =
    lastSentAt instanceof Date ? lastSentAt.getTime() : new Date(lastSentAt).getTime();
  if (Number.isNaN(sentTime)) {
    return false;
  }
  return now.getTime() < sentTime + cooldownSeconds * 1000;
}

/**
 * Returns the remaining cooldown duration in seconds, or 0 if expired.
 */
export function getRemainingCooldownSeconds(
  lastSentAt: Date | string,
  cooldownSeconds: number = DEFAULT_RESEND_COOLDOWN_SECONDS,
  now: Date = new Date()
): number {
  const sentTime =
    lastSentAt instanceof Date ? lastSentAt.getTime() : new Date(lastSentAt).getTime();
  if (Number.isNaN(sentTime)) {
    return 0;
  }
  const remainingMs = sentTime + cooldownSeconds * 1000 - now.getTime();
  return remainingMs > 0 ? Math.ceil(remainingMs / 1000) : 0;
}
