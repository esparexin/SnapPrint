import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  CancelEmailChangeRequestSchema,
  CancelEmailChangeResponseSchema,
  ConfirmEmailChangeRequestSchema,
  ConfirmEmailChangeResponseSchema,
} from '@snapprint/contracts';
import { clearOperatorSessionCookie } from './auth-utils.js';
import type { EmailChangeHandlerDeps } from './email-change-handlers.js';
import { sendEmailChangeNotifications } from './email-change-notifications.js';
import {
  verifyActiveUnlockedAccount,
  verifyAndConsumeChallengeOtp,
} from './email-change-service.js';
import {
  cancelEmailChangeChallenge,
  findEmailChangeChallenge,
} from './repositories/email-change.repository.js';
import {
  completeEmailChangeAtomically,
  recordEmailChangeAudit,
} from './repositories/email-change-commit.repository.js';

const sendErr = (reply: FastifyReply, status: number, code: string, message: string) =>
  reply.status(status).send({ statusCode: status, code, message });

export function createEmailChangeConfirmHandlers(deps: EmailChangeHandlerDeps) {
  return {
    async confirm(request: FastifyRequest, reply: FastifyReply) {
      const parsed = ConfirmEmailChangeRequestSchema.safeParse(request.body);
      if (!parsed.success)
        return sendErr(reply, 400, 'VALIDATION_ERROR', 'Invalid confirmation data');

      const db = deps.getDb();
      const config = deps.getConfig();
      const now = new Date();
      const acct = await verifyActiveUnlockedAccount(db, request.operator!.user.id, now);
      if (!acct.ok) return sendErr(reply, acct.status, acct.code, acct.message);

      const newEmail = parsed.data.newEmail.trim().toLowerCase();
      const sessionId = request.operator!.session.sessionId;
      const challenge = await findEmailChangeChallenge(
        db,
        parsed.data.challengeId,
        acct.user.id,
        sessionId
      );
      if (
        !challenge ||
        challenge.status !== 'awaiting_new_otp' ||
        challenge.newEmail !== newEmail ||
        challenge.expiresAt <= now
      ) {
        return sendErr(reply, 400, 'INVALID_OR_EXPIRED_CHALLENGE', 'Verification session expired.');
      }

      const otpRes = await verifyAndConsumeChallengeOtp({
        db,
        userId: acct.user.id,
        challengeId: challenge.id,
        email: newEmail,
        intent: 'email_change_new',
        candidateCode: parsed.data.code,
        now,
      });
      if (!otpRes.ok) return sendErr(reply, 400, 'INVALID_OR_EXPIRED_OTP', otpRes.message);

      const previousEmail = acct.user.email.trim().toLowerCase();

      try {
        const updatedUser = await completeEmailChangeAtomically(db, {
          challengeId: challenge.id,
          userId: acct.user.id,
          sessionId,
          expectedCurrentEmail: previousEmail,
          newEmail,
          now,
        });
        clearOperatorSessionCookie(reply, Boolean(config.cookieSecure));
        await recordEmailChangeAudit(db, {
          actorId: acct.user.id,
          action: 'user.login_email_changed',
          targetId: acct.user.id,
          metadata: { previousEmail, newEmail },
        });
        const warnings = await sendEmailChangeNotifications({
          db,
          emailService: deps.getEmailService(),
          log: request.log,
          userId: acct.user.id,
          userName: acct.user.name,
          oldEmail: previousEmail,
          newEmail,
          now,
        });
        return reply.status(200).send(
          ConfirmEmailChangeResponseSchema.parse({
            user: updatedUser,
            sessionRevoked: true,
            ...(warnings.length > 0 ? { notificationWarnings: warnings } : {}),
          })
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Email change failed';
        const isDup = msg.includes('EMAIL_ALREADY_IN_USE');
        await recordEmailChangeAudit(db, {
          actorId: acct.user.id,
          action: 'user.login_email_change_failed',
          targetId: acct.user.id,
          reason: isDup ? 'email_already_in_use' : 'concurrent_conflict',
          metadata: { challengeId: challenge.id },
        });
        return sendErr(reply, 409, isDup ? 'EMAIL_ALREADY_IN_USE' : 'EMAIL_CHANGE_CONFLICT', msg);
      }
    },

    async cancel(request: FastifyRequest, reply: FastifyReply) {
      const parsed = CancelEmailChangeRequestSchema.safeParse(request.body);
      if (!parsed.success) return sendErr(reply, 400, 'VALIDATION_ERROR', 'Invalid challenge ID');

      await cancelEmailChangeChallenge(deps.getDb(), {
        challengeId: parsed.data.challengeId,
        userId: request.operator!.user.id,
        sessionId: request.operator!.session.sessionId,
      });
      return reply.status(200).send(
        CancelEmailChangeResponseSchema.parse({
          challengeId: parsed.data.challengeId,
          status: 'cancelled',
        })
      );
    },
  };
}
