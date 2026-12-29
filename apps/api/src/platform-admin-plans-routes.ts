import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { Db } from 'mongodb';
import {
  CreateSubscriptionPlanRequestSchema,
  DeleteSubscriptionPlanResponseSchema,
  SubscriptionNotificationRequestSchema,
  SubscriptionNotificationResponseSchema,
  SubscriptionPlanMutationResponseSchema,
  SubscriptionPlansResponseSchema,
  UpdateSubscriptionPlanRequestSchema,
} from '@snapprint/contracts';
import { AppConfig, loadConfig } from './config.js';
import { getDb } from './db.js';
import { createEmailService, EmailService } from './email/email-service.js';
import { requirePlatformAdminAuth } from './plugins/authorization.js';
import {
  createSubscriptionPlan,
  deleteSubscriptionPlan,
  listSubscriptionPlans,
  updateSubscriptionPlan,
} from './repositories/platform-plans.repository.js';
import { sendStudioSubscriptionNotification } from './repositories/platform-subscription-notify.repository.js';

export interface PlatformAdminPlansRoutesOptions {
  getCustomDb?: () => Db;
  emailService?: EmailService;
  config?: AppConfig;
}

export const platformAdminPlansRoutes: FastifyPluginAsync<PlatformAdminPlansRoutesOptions> = async (
  fastify: FastifyInstance,
  options
) => {
  const getActiveDb = options.getCustomDb || getDb;
  const emailService = options.emailService ?? createEmailService(options.config ?? loadConfig());
  const adminAuth = requirePlatformAdminAuth(getActiveDb);

  // 1. List All Configured Plans
  fastify.get('/admin/plans', { preHandler: [adminAuth] }, async (_request, reply) => {
    const db = getActiveDb();
    const plans = await listSubscriptionPlans(db);
    return reply.status(200).send(SubscriptionPlansResponseSchema.parse({ plans }));
  });

  // 2. Create New Plan Tier
  fastify.post('/admin/plans', { preHandler: [adminAuth] }, async (request, reply) => {
    const db = getActiveDb();
    const actorId = request.operator?.user.id || 'system';
    const parsed = CreateSubscriptionPlanRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message || 'Invalid plan creation payload.',
      });
    }

    try {
      const created = await createSubscriptionPlan(db, parsed.data, actorId);
      return reply
        .status(201)
        .send(SubscriptionPlanMutationResponseSchema.parse({ plan: created }));
    } catch (err) {
      return reply.status(409).send({
        statusCode: 409,
        code: 'PLAN_EXISTS',
        message: err instanceof Error ? err.message : 'Plan creation failed.',
      });
    }
  });

  // 3. Update Existing Plan Tier
  fastify.put<{ Params: { planId: string } }>(
    '/admin/plans/:planId',
    { preHandler: [adminAuth] },
    async (request, reply) => {
      const db = getActiveDb();
      const actorId = request.operator?.user.id || 'system';
      const parsed = UpdateSubscriptionPlanRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          statusCode: 400,
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || 'Invalid plan update payload.',
        });
      }

      const updated = await updateSubscriptionPlan(db, request.params.planId, parsed.data, actorId);
      if (!updated) {
        return reply.status(404).send({
          statusCode: 404,
          code: 'PLAN_NOT_FOUND',
          message: 'Requested subscription plan was not found.',
        });
      }
      return reply
        .status(200)
        .send(SubscriptionPlanMutationResponseSchema.parse({ plan: updated }));
    }
  );

  // 4. Delete / Retire Plan Tier
  fastify.delete<{ Params: { planId: string } }>(
    '/admin/plans/:planId',
    { preHandler: [adminAuth] },
    async (request, reply) => {
      const db = getActiveDb();
      const actorId = request.operator?.user.id || 'system';
      const success = await deleteSubscriptionPlan(db, request.params.planId, actorId);
      if (!success) {
        return reply.status(404).send({
          statusCode: 404,
          code: 'PLAN_NOT_FOUND',
          message: 'Requested subscription plan was not found.',
        });
      }
      return reply.status(200).send(
        DeleteSubscriptionPlanResponseSchema.parse({
          success: true,
          deletedId: request.params.planId,
        })
      );
    }
  );

  // 5. Send Studio Subscription Notification Email
  fastify.post<{ Params: { studioId: string } }>(
    '/admin/studios/:studioId/subscription/notify',
    { preHandler: [adminAuth] },
    async (request, reply) => {
      const db = getActiveDb();
      const actorId = request.operator?.user.id || 'system';
      const parsed = SubscriptionNotificationRequestSchema.safeParse(request.body ?? {});
      if (!parsed.success) {
        return reply.status(400).send({
          statusCode: 400,
          code: 'VALIDATION_ERROR',
          message: parsed.error.issues[0]?.message || 'Invalid notification request payload.',
        });
      }

      const result = await sendStudioSubscriptionNotification(
        db,
        emailService,
        request.params.studioId,
        actorId,
        parsed.data
      );
      if (!result.ok) {
        return reply.status(result.status).send({
          statusCode: result.status,
          code: result.code,
          message: result.message,
        });
      }

      return reply.status(200).send(
        SubscriptionNotificationResponseSchema.parse({
          success: true,
          delivered: true,
          recipientEmail: result.recipientEmail,
          studioId: result.studioId,
          type: result.type,
          message: result.message,
        })
      );
    }
  );
};
