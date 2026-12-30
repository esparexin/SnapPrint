import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { Db } from 'mongodb';
import {
  AdminOverrideSubscriptionRequestSchema,
  AdminOverrideSubscriptionResponseSchema,
  ListPlatformStudioOptionsQuerySchema,
  ListPlatformStudioOptionsResponseSchema,
  ListPlatformSubscriptionsQuerySchema,
  ListPlatformSubscriptionsResponseSchema,
  PlatformStudioDetailsResponseSchema,
  StudioIdSchema,
} from '@snapprint/contracts';
import { getDb } from './db.js';
import { requirePlatformAdminAuth } from './plugins/authorization.js';
import { getPlatformStudioDetails } from './repositories/platform-admin.repository.js';
import { listPlatformStudioOptions } from './repositories/platform-admin-directory-query.repository.js';
import { listPlatformSubscriptions } from './repositories/platform-admin-subscriptions.repository.js';
import { overridePlatformStudioSubscription } from './repositories/platform-subscription-override.repository.js';

export interface PlatformAdminSubscriptionsRoutesOptions {
  getCustomDb?: () => Db;
}

export const platformAdminSubscriptionsRoutes: FastifyPluginAsync<
  PlatformAdminSubscriptionsRoutesOptions
> = async (fastify: FastifyInstance, options) => {
  const getActiveDb = options.getCustomDb || getDb;
  const adminAuth = requirePlatformAdminAuth(getActiveDb);

  fastify.get('/admin/studios/options', { preHandler: [adminAuth] }, async (request, reply) => {
    const query = ListPlatformStudioOptionsQuerySchema.safeParse(request.query);
    if (!query.success) {
      return reply.status(400).send({
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: 'Invalid studio options query parameters.',
        issues: query.error.issues,
      });
    }
    const result = await listPlatformStudioOptions(getActiveDb(), query.data);
    return reply.status(200).send(ListPlatformStudioOptionsResponseSchema.parse(result));
  });

  fastify.get('/admin/subscriptions', { preHandler: [adminAuth] }, async (request, reply) => {
    const query = ListPlatformSubscriptionsQuerySchema.safeParse(request.query);
    if (!query.success) {
      return reply.status(400).send({
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: 'Invalid subscriptions query parameters.',
        issues: query.error.issues,
      });
    }
    const result = await listPlatformSubscriptions(getActiveDb(), query.data);
    return reply.status(200).send(ListPlatformSubscriptionsResponseSchema.parse(result));
  });

  fastify.post(
    '/admin/studios/:studioId/subscription',
    { preHandler: [adminAuth] },
    async (request, reply) => {
      const sId = StudioIdSchema.safeParse((request.params as { studioId: string }).studioId);
      if (!sId.success) {
        return reply.status(400).send({
          statusCode: 400,
          code: 'INVALID_STUDIO_ID',
          message: 'Invalid studioId format.',
        });
      }
      const body = AdminOverrideSubscriptionRequestSchema.parse(request.body);
      const actorId = request.operator?.user.id || 'system';
      const updated = await overridePlatformStudioSubscription(
        getActiveDb(),
        sId.data,
        body,
        actorId
      );
      return reply.status(200).send(
        AdminOverrideSubscriptionResponseSchema.parse({
          success: true,
          subscription: updated,
        })
      );
    }
  );

  fastify.get(
    '/admin/studios/:studioId/details',
    { preHandler: [adminAuth] },
    async (request, reply) => {
      const sId = StudioIdSchema.safeParse((request.params as { studioId: string }).studioId);
      if (!sId.success) {
        return reply.status(400).send({
          statusCode: 400,
          code: 'INVALID_STUDIO_ID',
          message: 'Invalid studioId format.',
        });
      }
      const details = await getPlatformStudioDetails(getActiveDb(), sId.data);
      if (!details) {
        return reply.status(404).send({
          statusCode: 404,
          code: 'STUDIO_NOT_FOUND',
          message: `Studio '${sId.data}' was not found.`,
        });
      }
      return reply.status(200).send(PlatformStudioDetailsResponseSchema.parse(details));
    }
  );
};
