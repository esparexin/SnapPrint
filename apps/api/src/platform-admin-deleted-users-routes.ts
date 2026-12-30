import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { Db } from 'mongodb';
import { ListDeletedUsersQuerySchema, ListDeletedUsersResponseSchema } from '@snapprint/contracts';
import { getDb } from './db.js';
import { requirePlatformAdminAuth } from './plugins/authorization.js';
import { listDeletedUsers } from './repositories/deleted-users.repository.js';

export interface PlatformAdminDeletedUsersRoutesOptions {
  getCustomDb?: () => Db;
}

export const platformAdminDeletedUsersRoutes: FastifyPluginAsync<
  PlatformAdminDeletedUsersRoutesOptions
> = async (fastify: FastifyInstance, options) => {
  const getActiveDb = options.getCustomDb || getDb;
  const adminAuth = requirePlatformAdminAuth(getActiveDb);

  // GET /admin/deleted-users - Lists soft-deleted and closed operator and admin accounts
  fastify.get('/admin/deleted-users', { preHandler: [adminAuth] }, async (request, reply) => {
    const db = getActiveDb();
    const parsedQuery = ListDeletedUsersQuerySchema.safeParse(request.query);
    if (!parsedQuery.success) {
      return reply.status(400).send({
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: 'Invalid deleted users query parameters',
        issues: parsedQuery.error.issues,
      });
    }

    const result = await listDeletedUsers(db, parsedQuery.data);
    return reply.status(200).send(ListDeletedUsersResponseSchema.parse(result));
  });
};
