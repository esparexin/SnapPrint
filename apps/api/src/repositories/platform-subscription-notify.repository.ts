import { randomUUID } from 'node:crypto';
import { Db } from 'mongodb';
import { SubscriptionNotificationRequest } from '@snapprint/contracts';
import type { EmailService } from '../email/email-service.js';
import { renderSubscriptionNotificationEmail } from '../email/email-templates.js';
import { AUDIT_LOGS_COLLECTION } from './platform-admin.repository.js';
import { findSubscriptionPlanById } from './platform-plans.repository.js';
import { getStudioSubscription } from './subscription.repository.js';

export type SubscriptionNotifyResult =
  | {
      ok: true;
      studioId: string;
      recipientEmail: string;
      type: SubscriptionNotificationRequest['type'];
      message: string;
    }
  | {
      ok: false;
      status: number;
      code: string;
      message: string;
    };

async function resolveStudioRecipient(
  db: Db,
  studio: { ownerUserId?: string; contactEmail?: string },
  studioId: string
): Promise<{ email: string; name?: string } | null> {
  if (studio.ownerUserId) {
    const owner = await db
      .collection<{ email?: string; name?: string }>('users')
      .findOne({ id: studio.ownerUserId }, { projection: { _id: 0, email: 1, name: 1 } });
    if (owner?.email) return { email: owner.email, name: owner.name };
  }

  const membership = await db
    .collection<{ userId?: string }>('user_memberships')
    .findOne(
      { studioId, role: 'studio_owner', status: 'active' },
      { projection: { _id: 0, userId: 1 } }
    );
  if (membership?.userId) {
    const owner = await db
      .collection<{ email?: string; name?: string }>('users')
      .findOne({ id: membership.userId }, { projection: { _id: 0, email: 1, name: 1 } });
    if (owner?.email) return { email: owner.email, name: owner.name };
  }

  if (studio.contactEmail) return { email: studio.contactEmail };
  return null;
}

export async function sendStudioSubscriptionNotification(
  db: Db,
  emailService: EmailService,
  studioId: string,
  actorId: string,
  reqData: SubscriptionNotificationRequest
): Promise<SubscriptionNotifyResult> {
  const studio = await db
    .collection<{
      id: string;
      name?: string;
      ownerUserId?: string;
      contactEmail?: string;
    }>('studios')
    .findOne(
      { id: studioId },
      { projection: { _id: 0, id: 1, name: 1, ownerUserId: 1, contactEmail: 1 } }
    );
  if (!studio) {
    return { ok: false, status: 404, code: 'STUDIO_NOT_FOUND', message: 'Studio was not found.' };
  }

  const recipient = await resolveStudioRecipient(db, studio, studioId);
  if (!recipient) {
    return {
      ok: false,
      status: 422,
      code: 'RECIPIENT_EMAIL_MISSING',
      message: 'Studio owner email is unavailable for notification delivery.',
    };
  }

  const sub = await getStudioSubscription(db, studioId);
  const planDef = sub ? await findSubscriptionPlanById(db, sub.plan) : null;
  const rendered = renderSubscriptionNotificationEmail({
    studioName: studio.name || studioId,
    type: reqData.type,
    planLabel: planDef?.name ?? sub?.plan,
    expiresAt: sub?.expiresAt,
    customMessage: reqData.message,
  });

  try {
    await emailService.sendEmail({ to: recipient, ...rendered, kind: 'notification' });
  } catch (err) {
    await db.collection(AUDIT_LOGS_COLLECTION).insertOne({
      id: `audit_${randomUUID()}`,
      timestamp: new Date(),
      actorId,
      action: 'subscription.notification_failed',
      targetType: 'studio',
      targetId: studioId,
      metadata: {
        notificationType: reqData.type,
        recipientEmail: recipient.email,
        error: err instanceof Error ? err.message : String(err),
      },
    });
    return {
      ok: false,
      status: 502,
      code: 'EMAIL_DELIVERY_FAILED',
      message: 'Failed to deliver notification email.',
    };
  }

  await db.collection(AUDIT_LOGS_COLLECTION).insertOne({
    id: `audit_${randomUUID()}`,
    timestamp: new Date(),
    actorId,
    action: 'subscription.notification_sent',
    targetType: 'studio',
    targetId: studioId,
    metadata: {
      notificationType: reqData.type,
      recipientEmail: recipient.email,
      message: reqData.message,
      sentAt: new Date().toISOString(),
    },
  });

  return {
    ok: true,
    studioId,
    recipientEmail: recipient.email,
    type: reqData.type,
    message: `Subscription notification email sent to ${recipient.email}.`,
  };
}
