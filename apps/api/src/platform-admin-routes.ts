import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { Db } from 'mongodb';
import {
  AdminOverrideSubscriptionRequestSchema,
  AdminOverrideSubscriptionResponseSchema,
  CreatePlatformAdminUserRequestSchema,
  CreatePlatformAdminUserResponseSchema,
  ListPlatformAuditLogsResponseSchema,
  ListPlatformStudiosQuerySchema,
  ListPlatformStudiosResponseSchema,
  ListPlatformUsersResponseSchema,
  PlatformMetricsResponseSchema,
  PlatformStudioDetailsResponseSchema,
  StudioIdSchema,
  UpdatePlatformStudioStatusRequestSchema,
  UpdatePlatformStudioStatusResponseSchema,
  UpdatePlatformUserStatusRequestSchema,
  UpdatePlatformUserStatusResponseSchema,
} from '@snapprint/contracts';
import { getDb } from './db.js';
import { requirePlatformAdminAuth } from './plugins/authorization.js';
import {
  createPlatformAdminUser,
  getPlatformMetrics,
  getPlatformStudioDetails,
  listPlatformAuditLogs,
  listPlatformStudios,
  listPlatformUsers,
  updatePlatformUserStatus,
  updateStudioStatusWithAudit,
} from './repositories/platform-admin.repository.js';
import { overridePlatformStudioSubscription } from './repositories/platform-subscription-override.repository.js';

export interface PlatformAdminRoutesOptions {
  getCustomDb?: () => Db;
}

export const platformAdminRoutes: FastifyPluginAsync<PlatformAdminRoutesOptions> = async (
  fastify: FastifyInstance,
  options
) => {
  const getActiveDb = options.getCustomDb || getDb;
  const adminAuth = requirePlatformAdminAuth(getActiveDb);
  const parseStudioId = (raw: string, reply: import('fastify').FastifyReply) => {
    const res = StudioIdSchema.safeParse(raw);
    if (res.success) return res.data;
    reply
      .status(400)
      .send({ statusCode: 400, code: 'INVALID_STUDIO_ID', message: 'Invalid studioId format.' });
    return null;
  };

  fastify.get('/admin/metrics', { preHandler: [adminAuth] }, async (_request, reply) => {
    return reply
      .status(200)
      .send(PlatformMetricsResponseSchema.parse(await getPlatformMetrics(getActiveDb())));
  });

  fastify.get('/admin/studios', { preHandler: [adminAuth] }, async (request, reply) => {
    const query = ListPlatformStudiosQuerySchema.parse(request.query);
    return reply
      .status(200)
      .send(
        ListPlatformStudiosResponseSchema.parse(await listPlatformStudios(getActiveDb(), query))
      );
  });

  fastify.patch(
    '/admin/studios/:studioId/status',
    { preHandler: [adminAuth] },
    async (request, reply) => {
      const db = getActiveDb();
      const studioId = parseStudioId((request.params as { studioId: string }).studioId, reply);
      if (!studioId) return;

      const body = UpdatePlatformStudioStatusRequestSchema.parse(request.body);
      const actorId = request.operator?.user.id || 'system';

      const updated = await updateStudioStatusWithAudit(
        db,
        studioId,
        body.status,
        actorId,
        body.reason
      );

      if (!updated) {
        return reply.status(404).send({
          statusCode: 404,
          code: 'STUDIO_NOT_FOUND',
          message: 'Requested shop was not found.',
        });
      }

      return reply
        .status(200)
        .send(UpdatePlatformStudioStatusResponseSchema.parse({ studio: updated }));
    }
  );

  fastify.get('/admin/audit-logs', { preHandler: [adminAuth] }, async (request, reply) => {
    const query = request.query as { limit?: string };
    const limit = query?.limit ? Math.min(100, Math.max(1, parseInt(query.limit, 10))) : 50;
    return reply
      .status(200)
      .send(
        ListPlatformAuditLogsResponseSchema.parse(await listPlatformAuditLogs(getActiveDb(), limit))
      );
  });

  fastify.get('/admin/users', { preHandler: [adminAuth] }, async (request, reply) => {
    const query = request.query as { limit?: string };
    const limit = query?.limit ? Math.min(100, Math.max(1, parseInt(query.limit, 10))) : 50;
    return reply
      .status(200)
      .send(ListPlatformUsersResponseSchema.parse(await listPlatformUsers(getActiveDb(), limit)));
  });

  fastify.post('/admin/users', { preHandler: [adminAuth] }, async (request, reply) => {
    const db = getActiveDb();
    const body = CreatePlatformAdminUserRequestSchema.parse(request.body);
    const actorId = request.operator?.user.id || 'system';
    const user = await createPlatformAdminUser(db, body, actorId);
    return reply
      .status(201)
      .send(CreatePlatformAdminUserResponseSchema.parse({ success: true, user }));
  });

  fastify.patch(
    '/admin/users/:userId/status',
    { preHandler: [adminAuth] },
    async (request, reply) => {
      const db = getActiveDb();
      const params = request.params as { userId: string };
      const body = UpdatePlatformUserStatusRequestSchema.parse(request.body);
      const actorId = request.operator?.user.id || 'system';

      try {
        const result = await updatePlatformUserStatus(db, params.userId, body.status, actorId);
        return reply.status(200).send(UpdatePlatformUserStatusResponseSchema.parse(result));
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        const isSelf = msg.includes('SELF_SUSPENSION_PREVENTED');
        return reply.status(isSelf ? 400 : 404).send({
          statusCode: isSelf ? 400 : 404,
          code: isSelf ? 'SELF_SUSPENSION_PREVENTED' : 'USER_NOT_FOUND',
          message: msg,
        });
      }
    }
  );

  fastify.get(
    '/admin/studios/:studioId/details',
    { preHandler: [adminAuth] },
    async (request, reply) => {
      const db = getActiveDb();
      const studioId = parseStudioId((request.params as { studioId: string }).studioId, reply);
      if (!studioId) return;

      const details = await getPlatformStudioDetails(db, studioId);
      if (!details) {
        return reply.status(404).send({
          statusCode: 404,
          code: 'STUDIO_NOT_FOUND',
          message: `Studio '${studioId}' was not found.`,
        });
      }

      return reply.status(200).send(PlatformStudioDetailsResponseSchema.parse(details));
    }
  );

  fastify.post(
    '/admin/studios/:studioId/subscription',
    { preHandler: [adminAuth] },
    async (request, reply) => {
      const db = getActiveDb();
      const studioId = parseStudioId((request.params as { studioId: string }).studioId, reply);
      if (!studioId) return;

      const body = AdminOverrideSubscriptionRequestSchema.parse(request.body);
      const actorId = request.operator?.user.id || 'system';
      const updated = await overridePlatformStudioSubscription(db, studioId, body, actorId);

      return reply.status(200).send(
        AdminOverrideSubscriptionResponseSchema.parse({
          success: true,
          subscription: updated,
        })
      );
    }
  );
};
