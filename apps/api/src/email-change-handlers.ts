import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Db } from 'mongodb';
import {
  DEFAULT_RESEND_COOLDOWN_SECONDS,
  RequestCurrentEmailOtpResponseSchema,
  RequestNewEmailOtpRequestSchema,
  RequestNewEmailOtpResponseSchema,
  VerifyCurrentEmailOtpRequestSchema,
  VerifyCurrentEmailOtpResponseSchema,
} from '@snapprint/contracts';
import { maskEmailAddress, validateReplacementEmail } from '@snapprint/domain';
import type { AppConfig } from './config.js';
import { createEmailChangeConfirmHandlers } from './email-change-confirm-handler.js';
import {
  dispatchEmailChangeOtp,
  verifyActiveUnlockedAccount,
  verifyAndConsumeChallengeOtp,
} from './email-change-service.js';
import type { EmailService } from './email/email-service.js';
import {
  checkCanonicalEmailConflict,
  createOrReuseCurrentEmailChallenge,
  findEmailChangeChallenge,
  markCurrentEmailVerified,
  setChallengeNewEmailTarget,
} from './repositories/email-change.repository.js';

export interface EmailChangeHandlerDeps {
  getDb: () => Db;
  getConfig: () => AppConfig;
  getEmailService: () => EmailService;
}

export const sendEmailChangeErr = (
  reply: FastifyReply,
  status: number,
  code: string,
  message: string
) => reply.status(status).send({ statusCode: status, code, message });

export function createEmailChangeHandlers(deps: EmailChangeHandlerDeps) {
  const confirmHandlers = createEmailChangeConfirmHandlers(deps);

  return {
    ...confirmHandlers,
    async requestCurrent(request: FastifyRequest, reply: FastifyReply) {
      const db = deps.getDb();
      const now = new Date();
      const acct = await verifyActiveUnlockedAccount(db, request.operator!.user.id, now);
      if (!acct.ok) return sendEmailChangeErr(reply, acct.status, acct.code, acct.message);

      const challenge = await createOrReuseCurrentEmailChallenge(db, {
        userId: acct.user.id,
        sessionId: request.operator!.session.sessionId,
        currentEmail: acct.user.email,
        now,
      });

      const sent = await dispatchEmailChangeOtp({
        db,
        config: deps.getConfig(),
        emailService: deps.getEmailService(),
        log: request.log,
        user: acct.user,
        challengeId: challenge.id,
        targetEmail: acct.user.email,
        intent: 'email_change_current',
        now,
      });
      if (!sent.ok) return sendEmailChangeErr(reply, sent.status, sent.code, sent.message);

      return reply.status(200).send(
        RequestCurrentEmailOtpResponseSchema.parse({
          challengeId: challenge.id,
          maskedCurrentEmail: maskEmailAddress(acct.user.email),
          resendCooldownSeconds: DEFAULT_RESEND_COOLDOWN_SECONDS,
          retryAfterSeconds: sent.retryAfterSeconds,
          expiresAt: challenge.expiresAt.toISOString(),
        })
      );
    },

    async verifyCurrent(request: FastifyRequest, reply: FastifyReply) {
      const parsed = VerifyCurrentEmailOtpRequestSchema.safeParse(request.body);
      if (!parsed.success)
        return sendEmailChangeErr(reply, 400, 'VALIDATION_ERROR', 'Invalid verification code');

      const db = deps.getDb();
      const now = new Date();
      const acct = await verifyActiveUnlockedAccount(db, request.operator!.user.id, now);
      if (!acct.ok) return sendEmailChangeErr(reply, acct.status, acct.code, acct.message);

      const sessionId = request.operator!.session.sessionId;
      const challenge = await findEmailChangeChallenge(
        db,
        parsed.data.challengeId,
        acct.user.id,
        sessionId
      );
      if (!challenge || challenge.status !== 'awaiting_current_otp' || challenge.expiresAt <= now) {
        return sendEmailChangeErr(
          reply,
          400,
          'INVALID_OR_EXPIRED_CHALLENGE',
          'Verification session expired.'
        );
      }

      const otpRes = await verifyAndConsumeChallengeOtp({
        db,
        userId: acct.user.id,
        challengeId: challenge.id,
        email: acct.user.email,
        intent: 'email_change_current',
        candidateCode: parsed.data.code,
        now,
      });
      if (!otpRes.ok)
        return sendEmailChangeErr(reply, 400, 'INVALID_OR_EXPIRED_OTP', otpRes.message);

      const updated = await markCurrentEmailVerified(db, {
        challengeId: challenge.id,
        userId: acct.user.id,
        sessionId,
        currentEmail: acct.user.email,
        now,
      });
      if (!updated)
        return sendEmailChangeErr(
          reply,
          409,
          'EMAIL_CHANGE_CONFLICT',
          'Verification state changed.'
        );

      return reply.status(200).send(
        VerifyCurrentEmailOtpResponseSchema.parse({
          challengeId: updated.id,
          status: 'current_verified',
          expiresAt: updated.expiresAt.toISOString(),
        })
      );
    },

    async requestNew(request: FastifyRequest, reply: FastifyReply) {
      const parsed = RequestNewEmailOtpRequestSchema.safeParse(request.body);
      if (!parsed.success)
        return sendEmailChangeErr(reply, 400, 'VALIDATION_ERROR', 'Invalid replacement email');

      const db = deps.getDb();
      const now = new Date();
      const acct = await verifyActiveUnlockedAccount(db, request.operator!.user.id, now);
      if (!acct.ok) return sendEmailChangeErr(reply, acct.status, acct.code, acct.message);

      const check = validateReplacementEmail(acct.user.email, parsed.data.newEmail);
      if (!check.valid)
        return sendEmailChangeErr(reply, 400, check.code ?? 'VALIDATION_ERROR', check.message!);

      if (await checkCanonicalEmailConflict(db, check.normalizedEmail, acct.user.id)) {
        return sendEmailChangeErr(
          reply,
          409,
          'EMAIL_ALREADY_IN_USE',
          'This email is already associated with another account.'
        );
      }

      const challenge = await setChallengeNewEmailTarget(db, {
        challengeId: parsed.data.challengeId,
        userId: acct.user.id,
        sessionId: request.operator!.session.sessionId,
        currentEmail: acct.user.email,
        newEmail: check.normalizedEmail,
        now,
      });
      if (!challenge)
        return sendEmailChangeErr(
          reply,
          400,
          'INVALID_OR_EXPIRED_CHALLENGE',
          'Verify current email first.'
        );

      const sent = await dispatchEmailChangeOtp({
        db,
        config: deps.getConfig(),
        emailService: deps.getEmailService(),
        log: request.log,
        user: acct.user,
        challengeId: challenge.id,
        targetEmail: check.normalizedEmail,
        intent: 'email_change_new',
        now,
      });
      if (!sent.ok) return sendEmailChangeErr(reply, sent.status, sent.code, sent.message);

      return reply.status(200).send(
        RequestNewEmailOtpResponseSchema.parse({
          challengeId: challenge.id,
          newEmail: check.normalizedEmail,
          resendCooldownSeconds: DEFAULT_RESEND_COOLDOWN_SECONDS,
          retryAfterSeconds: sent.retryAfterSeconds,
          expiresAt: challenge.expiresAt.toISOString(),
        })
      );
    },
  };
}
