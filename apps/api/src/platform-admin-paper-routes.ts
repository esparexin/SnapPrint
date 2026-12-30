import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { Db } from 'mongodb';
import {
  AdminStudioPrintSettingsRequestSchema,
  AdminStudioPrintSettingsResponseSchema,
  CreateCustomPaperSizeRequestSchema,
  CustomPaperSizeSchema,
  DeleteCustomPaperSizeResponseSchema,
  PrinterIdSchema,
  StudioIdSchema,
  UpdateCustomPaperSizeRequestSchema,
} from '@snapprint/contracts';
import { getDb } from './db.js';
import { requirePlatformAdminAuth } from './plugins/authorization.js';
import {
  adminCreateCustomPaperSizeWithAudit,
  adminDeleteCustomPaperSizeWithAudit,
  adminUpdateCustomPaperSizeWithAudit,
  adminUpdateStudioPrintSettingsWithAudit,
} from './repositories/platform-admin-printer.repository.js';
import { PrintRatesValidationError } from './repositories/studio-payment-sync.js';

export interface PlatformAdminPaperRoutesOptions {
  getCustomDb?: () => Db;
}

export const platformAdminPaperRoutes: FastifyPluginAsync<PlatformAdminPaperRoutesOptions> = async (
  fastify: FastifyInstance,
  options
) => {
  const getActiveDb = options.getCustomDb || getDb;
  const adminAuth = requirePlatformAdminAuth(getActiveDb);

  fastify.post(
    '/admin/studios/:studioId/printers/:printerId/paper-sizes',
    { preHandler: [adminAuth] },
    async (req, reply) => {
      const { studioId, printerId } = req.params as { studioId: string; printerId: string };
      const sId = StudioIdSchema.safeParse(studioId);
      const pId = PrinterIdSchema.safeParse(printerId);
      if (!sId.success || !pId.success) {
        return reply
          .status(400)
          .send({ statusCode: 400, code: 'VALIDATION_ERROR', message: 'Invalid ID.' });
      }
      const body = CreateCustomPaperSizeRequestSchema.omit({ printerId: true }).safeParse(req.body);
      if (!body.success) {
        return reply
          .status(400)
          .send({ statusCode: 400, code: 'VALIDATION_ERROR', message: 'Invalid paper size.' });
      }
      const created = await adminCreateCustomPaperSizeWithAudit(
        getActiveDb(),
        sId.data,
        pId.data,
        body.data,
        req.operator?.user.id || 'system'
      );
      if (!created) {
        return reply
          .status(404)
          .send({ statusCode: 404, code: 'PRINTER_NOT_FOUND', message: 'Printer not found.' });
      }
      return reply.status(201).send(CustomPaperSizeSchema.parse(created));
    }
  );

  fastify.patch(
    '/admin/studios/:studioId/paper-sizes/:id',
    { preHandler: [adminAuth] },
    async (req, reply) => {
      const { studioId, id } = req.params as { studioId: string; id: string };
      const sId = StudioIdSchema.safeParse(studioId);
      if (!sId.success) {
        return reply
          .status(400)
          .send({ statusCode: 400, code: 'INVALID_STUDIO_ID', message: 'Invalid studioId.' });
      }
      const body = UpdateCustomPaperSizeRequestSchema.safeParse(req.body);
      if (!body.success) {
        return reply
          .status(400)
          .send({ statusCode: 400, code: 'VALIDATION_ERROR', message: 'Invalid payload.' });
      }
      const updated = await adminUpdateCustomPaperSizeWithAudit(
        getActiveDb(),
        sId.data,
        id,
        body.data,
        req.operator?.user.id || 'system'
      );
      if (!updated) {
        return reply.status(404).send({
          statusCode: 404,
          code: 'PAPER_SIZE_NOT_FOUND',
          message: 'Paper size not found.',
        });
      }
      return reply.status(200).send(CustomPaperSizeSchema.parse(updated));
    }
  );

  fastify.delete(
    '/admin/studios/:studioId/paper-sizes/:id',
    { preHandler: [adminAuth] },
    async (req, reply) => {
      const { studioId, id } = req.params as { studioId: string; id: string };
      const sId = StudioIdSchema.safeParse(studioId);
      if (!sId.success) {
        return reply
          .status(400)
          .send({ statusCode: 400, code: 'INVALID_STUDIO_ID', message: 'Invalid studioId.' });
      }
      const deleted = await adminDeleteCustomPaperSizeWithAudit(
        getActiveDb(),
        sId.data,
        id,
        req.operator?.user.id || 'system'
      );
      if (!deleted) {
        return reply.status(404).send({
          statusCode: 404,
          code: 'PAPER_SIZE_NOT_FOUND',
          message: 'Paper size not found.',
        });
      }
      return reply
        .status(200)
        .send(DeleteCustomPaperSizeResponseSchema.parse({ success: true, id }));
    }
  );

  fastify.patch(
    '/admin/studios/:studioId/print-settings',
    { preHandler: [adminAuth] },
    async (req, reply) => {
      const sId = StudioIdSchema.safeParse((req.params as { studioId: string }).studioId);
      if (!sId.success) {
        return reply
          .status(400)
          .send({ statusCode: 400, code: 'INVALID_STUDIO_ID', message: 'Invalid studioId.' });
      }
      const body = AdminStudioPrintSettingsRequestSchema.safeParse(req.body);
      if (!body.success) {
        return reply
          .status(400)
          .send({ statusCode: 400, code: 'VALIDATION_ERROR', message: 'Invalid print settings.' });
      }
      try {
        const updated = await adminUpdateStudioPrintSettingsWithAudit(
          getActiveDb(),
          sId.data,
          body.data,
          req.operator?.user.id || 'system'
        );
        if (!updated) {
          return reply
            .status(404)
            .send({ statusCode: 404, code: 'STUDIO_NOT_FOUND', message: 'Studio not found.' });
        }
        return reply.status(200).send(
          AdminStudioPrintSettingsResponseSchema.parse({
            success: true,
            settings: updated.settings,
          })
        );
      } catch (err) {
        if (err instanceof PrintRatesValidationError) {
          return reply.status(400).send({
            statusCode: 400,
            code: 'VALIDATION_ERROR',
            message: err.message,
            issues: err.issues,
          });
        }
        throw err;
      }
    }
  );
};
