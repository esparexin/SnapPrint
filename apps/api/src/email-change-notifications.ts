import type { FastifyBaseLogger } from 'fastify';
import type { Db } from 'mongodb';
import { maskEmailAddress } from '@snapprint/domain';
import {
  renderEmailChangedNewNoticeEmail,
  renderEmailChangedOldNoticeEmail,
} from './email/email-change-templates.js';
import type { EmailService } from './email/email-service.js';
import { recordEmailChangeAudit } from './repositories/email-change-commit.repository.js';

export async function sendEmailChangeNotifications(params: {
  db: Db;
  emailService: EmailService;
  log: FastifyBaseLogger;
  userId: string;
  userName?: string;
  oldEmail: string;
  newEmail: string;
  now: Date;
}): Promise<string[]> {
  const warnings: string[] = [];
  const changedAtIso = params.now.toISOString();
  const targets = [
    {
      role: 'old_email' as const,
      email: params.oldEmail,
      rendered: renderEmailChangedOldNoticeEmail({
        newEmailMasked: maskEmailAddress(params.newEmail),
        changedAtIso,
      }),
    },
    {
      role: 'new_email' as const,
      email: params.newEmail,
      rendered: renderEmailChangedNewNoticeEmail({ changedAtIso }),
    },
  ];

  for (const target of targets) {
    try {
      await params.emailService.sendEmail({
        to: { email: target.email, name: params.userName },
        subject: target.rendered.subject,
        html: target.rendered.html,
        text: target.rendered.text,
        kind: 'notification',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Notification delivery failed';
      params.log.warn(
        { err, userId: params.userId, recipientRole: target.role },
        'Failed to deliver login email change notification'
      );
      await recordEmailChangeAudit(params.db, {
        actorId: params.userId,
        action: 'user.login_email_change_notification_failed',
        targetId: params.userId,
        reason: msg,
        metadata: { recipientRole: target.role, email: target.email },
      });
      warnings.push(`Could not deliver security notification to ${target.role.replace('_', ' ')}.`);
    }
  }

  return warnings;
}
