import { randomBytes } from 'node:crypto';
import type { FastifyBaseLogger } from 'fastify';
import type { Db } from 'mongodb';
import {
  buildEmailChangeOtpContext,
  calculateOtpExpiry,
  DEFAULT_RESEND_COOLDOWN_SECONDS,
  EmailChangeOtpIntent,
  isAccountLockedOut,
} from '@snapprint/domain';
import { generateSecureOtp, hashOtpVerifier, verifyOtp } from '@snapprint/domain/server';
import { MAX_FAILED_LOGIN_ATTEMPTS, runWithOtpDispatchLock } from './auth-utils.js';
import type { AppConfig } from './config.js';
import {
  renderEmailChangeCurrentOtpEmail,
  renderEmailChangeNewOtpEmail,
} from './email/email-change-templates.js';
import type { EmailService } from './email/email-service.js';
import {
  checkResendCooldown,
  consumeOtpAtomically,
  createOtpRecord,
  findActiveOtp,
  invalidatePendingOtps,
  recordFailedAttempt,
} from './repositories/otp.repository.js';
import { findActiveUserDocById } from './repositories/email-change.repository.js';
import { recordEmailChangeAudit } from './repositories/email-change-commit.repository.js';
import type { UserDocument } from './repositories/user.repository.js';

export type AccountCheckResult =
  | { ok: true; user: UserDocument }
  | { ok: false; status: number; code: string; message: string };

export async function verifyActiveUnlockedAccount(
  db: Db,
  userId: string,
  now: Date = new Date()
): Promise<AccountCheckResult> {
  const user = await findActiveUserDocById(db, userId);
  if (!user || user.status !== 'active') {
    return {
      ok: false,
      status: 403,
      code: 'USER_INACTIVE',
      message: 'Account is inactive or unavailable.',
    };
  }
  if (isAccountLockedOut(user, MAX_FAILED_LOGIN_ATTEMPTS, now)) {
    return {
      ok: false,
      status: 403,
      code: 'ACCOUNT_LOCKED',
      message: 'Account is temporarily locked. Please try again later.',
    };
  }
  return { ok: true, user };
}

export async function dispatchEmailChangeOtp(params: {
  db: Db;
  config: AppConfig;
  emailService: EmailService;
  log: FastifyBaseLogger;
  user: UserDocument;
  challengeId: string;
  targetEmail: string;
  intent: EmailChangeOtpIntent;
  now?: Date;
}): Promise<
  | { ok: true; retryAfterSeconds: number }
  | { ok: false; status: number; code: string; message: string }
> {
  return runWithOtpDispatchLock(params.targetEmail, params.intent, async () => {
    const now = params.now ?? new Date();
    const cooldown = await checkResendCooldown(params.db, params.targetEmail, params.intent, now);
    if (!cooldown.canResend) {
      return { ok: true, retryAfterSeconds: cooldown.remainingCooldownSeconds };
    }

    const code = generateSecureOtp();
    const context = buildEmailChangeOtpContext({
      intent: params.intent,
      userId: params.user.id,
      challengeId: params.challengeId,
      email: params.targetEmail,
    });
    const verifier = hashOtpVerifier(code, undefined, context);
    const otpId = `otp_${randomBytes(12).toString('hex')}`;
    const expiresAt = calculateOtpExpiry(now, params.config.otpTtlMinutes);

    await createOtpRecord(params.db, {
      id: otpId,
      email: params.targetEmail,
      intent: params.intent,
      userId: params.user.id,
      challengeId: params.challengeId,
      verifier,
      expiresAt,
    });

    const emailContent =
      params.intent === 'email_change_current'
        ? renderEmailChangeCurrentOtpEmail(code, params.config.otpTtlMinutes)
        : renderEmailChangeNewOtpEmail(code, params.config.otpTtlMinutes);

    try {
      await params.emailService.sendEmail({
        to: { email: params.targetEmail, name: params.user.name },
        subject: emailContent.subject,
        html: emailContent.html,
        text: emailContent.text,
        otp: code,
        kind: 'otp',
        variables: { otp: code, name: params.user.name || 'Account Owner' },
      });
    } catch (err) {
      if (params.config.nodeEnv === 'development') {
        params.log.warn(
          { err, userId: params.user.id, devOtpCode: code },
          '[DEV] Email change OTP delivery failed; OTP logged for local testing'
        );
      } else {
        await invalidatePendingOtps(params.db, params.targetEmail, params.intent);
        await recordEmailChangeAudit(params.db, {
          actorId: params.user.id,
          action: 'user.login_email_change_failed',
          targetId: params.user.id,
          reason: 'otp_delivery_failed',
          metadata: { step: params.intent, challengeId: params.challengeId },
        });
        return {
          ok: false,
          status: 502,
          code: 'EMAIL_DELIVERY_FAILED',
          message: 'Unable to send verification code email. Please try again.',
        };
      }
    }

    return { ok: true, retryAfterSeconds: DEFAULT_RESEND_COOLDOWN_SECONDS };
  });
}

export async function verifyAndConsumeChallengeOtp(params: {
  db: Db;
  userId: string;
  challengeId: string;
  email: string;
  intent: EmailChangeOtpIntent;
  candidateCode: string;
  now: Date;
}): Promise<{ ok: true } | { ok: false; message: string }> {
  const activeOtp = await findActiveOtp(params.db, params.email, params.intent, params.now, {
    userId: params.userId,
    challengeId: params.challengeId,
  });
  const ctx = buildEmailChangeOtpContext({
    intent: params.intent,
    userId: params.userId,
    challengeId: params.challengeId,
    email: params.email,
  });

  if (!activeOtp || !verifyOtp(params.candidateCode, activeOtp.verifier, ctx)) {
    if (activeOtp) await recordFailedAttempt(params.db, activeOtp.id);
    await recordEmailChangeAudit(params.db, {
      actorId: params.userId,
      action: 'user.login_email_change_failed',
      targetId: params.userId,
      reason: `invalid_${params.intent}_otp`,
      metadata: { challengeId: params.challengeId },
    });
    return { ok: false, message: 'Invalid or expired verification code.' };
  }

  const consumed = await consumeOtpAtomically(params.db, activeOtp.id, params.now);
  if (!consumed) {
    return { ok: false, message: 'Verification code already used or expired.' };
  }
  return { ok: true };
}
