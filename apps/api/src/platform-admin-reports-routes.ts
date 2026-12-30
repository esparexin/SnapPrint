import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { Db } from 'mongodb';
import {
  AdminStudioJobsReportQuerySchema,
  AdminStudioJobsReportResponseSchema,
  AdminStudioOrdersReportQuerySchema,
  AdminStudioOrdersReportResponseSchema,
  AdminStudioPrintReportSummarySchema,
  StudioIdSchema,
} from '@snapprint/contracts';
import { getDb } from './db.js';
import { requirePlatformAdminAuth } from './plugins/authorization.js';
import {
  getAdminStudioPrintReportSummary,
  listAdminStudioOrders,
  listAdminStudioPrintJobs,
} from './repositories/platform-admin-reports.repository.js';

export interface PlatformAdminReportsRoutesOptions {
  getCustomDb?: () => Db;
}

export const platformAdminReportsRoutes: FastifyPluginAsync<
  PlatformAdminReportsRoutesOptions
> = async (fastify: FastifyInstance, options) => {
  const getActiveDb = options.getCustomDb || getDb;
  const adminAuth = requirePlatformAdminAuth(getActiveDb);

  fastify.get(
    '/admin/studios/:studioId/reports/summary',
    { preHandler: [adminAuth] },
    async (req, reply) => {
      const sId = StudioIdSchema.safeParse((req.params as { studioId: string }).studioId);
      if (!sId.success) {
        return reply.status(400).send({
          statusCode: 400,
          code: 'INVALID_STUDIO_ID',
          message: 'Invalid studioId format.',
        });
      }

      const summary = await getAdminStudioPrintReportSummary(getActiveDb(), sId.data);
      if (!summary) {
        return reply.status(404).send({
          statusCode: 404,
          code: 'STUDIO_NOT_FOUND',
          message: `Studio '${sId.data}' was not found.`,
        });
      }

      return reply.status(200).send(AdminStudioPrintReportSummarySchema.parse(summary));
    }
  );

  fastify.get(
    '/admin/studios/:studioId/reports/orders',
    { preHandler: [adminAuth] },
    async (req, reply) => {
      const sId = StudioIdSchema.safeParse((req.params as { studioId: string }).studioId);
      if (!sId.success) {
        return reply.status(400).send({
          statusCode: 400,
          code: 'INVALID_STUDIO_ID',
          message: 'Invalid studioId format.',
        });
      }

      const query = AdminStudioOrdersReportQuerySchema.safeParse(req.query);
      if (!query.success) {
        return reply.status(400).send({
          statusCode: 400,
          code: 'VALIDATION_ERROR',
          message: 'Invalid orders query parameters.',
        });
      }

      const data = await listAdminStudioOrders(getActiveDb(), sId.data, query.data);
      return reply.status(200).send(AdminStudioOrdersReportResponseSchema.parse(data));
    }
  );

  fastify.get(
    '/admin/studios/:studioId/reports/print-jobs',
    { preHandler: [adminAuth] },
    async (req, reply) => {
      const sId = StudioIdSchema.safeParse((req.params as { studioId: string }).studioId);
      if (!sId.success) {
        return reply.status(400).send({
          statusCode: 400,
          code: 'INVALID_STUDIO_ID',
          message: 'Invalid studioId format.',
        });
      }

      const query = AdminStudioJobsReportQuerySchema.safeParse(req.query);
      if (!query.success) {
        return reply.status(400).send({
          statusCode: 400,
          code: 'VALIDATION_ERROR',
          message: 'Invalid print-jobs query parameters.',
        });
      }

      const data = await listAdminStudioPrintJobs(getActiveDb(), sId.data, query.data);
      return reply.status(200).send(AdminStudioJobsReportResponseSchema.parse(data));
    }
  );
};
