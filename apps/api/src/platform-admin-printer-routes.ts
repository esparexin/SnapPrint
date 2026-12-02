import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { Db } from 'mongodb';
import {
  AdminCreatePrinterRequestSchema,
  AdminUpdatePrinterRequestSchema,
  PrinterIdSchema,
  StudioIdSchema,
} from '@snapprint/contracts';
import { getDb } from './db.js';
import { requirePlatformAdminAuth } from './plugins/authorization.js';
import {
  adminCreatePrinterWithAudit,
  adminDeletePrinterWithAudit,
  adminUpdatePrinterWithAudit,
  getAdminStudioPrintersView,
} from './repositories/platform-admin-printer.repository.js';
import { findStudioPrinterById } from './repositories/printer.repository.js';

export interface PlatformAdminPrinterRoutesOptions {
  getCustomDb?: () => Db;
}

function hasColorRates(rates?: Record<string, Record<string, unknown>>): boolean {
  return Boolean(
    rates && Object.values(rates).some((r) => r && 'color' in r && r.color !== undefined)
  );
}

export const platformAdminPrinterRoutes: FastifyPluginAsync<
  PlatformAdminPrinterRoutesOptions
> = async (fastify: FastifyInstance, options) => {
  const getActiveDb = options.getCustomDb || getDb;
  const adminAuth = requirePlatformAdminAuth(getActiveDb);

  fastify.get(
    '/admin/studios/:studioId/printers',
    { preHandler: [adminAuth] },
    async (req, reply) => {
      const sId = StudioIdSchema.safeParse((req.params as { studioId: string }).studioId);
      if (!sId.success) {
        return reply
          .status(400)
          .send({ statusCode: 400, code: 'INVALID_STUDIO_ID', message: 'Invalid studioId.' });
      }
      const view = await getAdminStudioPrintersView(getActiveDb(), sId.data);
      if (!view) {
        return reply
          .status(404)
          .send({ statusCode: 404, code: 'STUDIO_NOT_FOUND', message: 'Studio not found.' });
      }
      return reply.status(200).send(view);
    }
  );

  fastify.post(
    '/admin/studios/:studioId/printers',
    { preHandler: [adminAuth] },
    async (req, reply) => {
      const sId = StudioIdSchema.safeParse((req.params as { studioId: string }).studioId);
      if (!sId.success) {
        return reply
          .status(400)
          .send({ statusCode: 400, code: 'INVALID_STUDIO_ID', message: 'Invalid studioId.' });
      }
      const body = AdminCreatePrinterRequestSchema.safeParse(req.body);
      if (!body.success) {
        return reply
          .status(400)
          .send({ statusCode: 400, code: 'VALIDATION_ERROR', message: 'Invalid printer payload.' });
      }
      if (
        !body.data.isColorSupported &&
        (hasColorRates(body.data.printRates) ||
          body.data.printMode === 'color_only' ||
          body.data.printMode === 'both')
      ) {
        return reply
          .status(400)
          .send({ statusCode: 400, code: 'COLOR_NOT_SUPPORTED', message: 'Color not supported.' });
      }
      if (body.data.duplexSupport !== 'supported' && body.data.supportedDuplexSizes?.length) {
        return reply.status(400).send({
          statusCode: 400,
          code: 'DUPLEX_NOT_SUPPORTED',
          message: 'Duplex not supported.',
        });
      }
      const created = await adminCreatePrinterWithAudit(
        getActiveDb(),
        sId.data,
        body.data,
        req.operator?.user.id || 'system'
      );
      if (!created) {
        return reply
          .status(404)
          .send({ statusCode: 404, code: 'STUDIO_NOT_FOUND', message: 'Studio not found.' });
      }
      return reply.status(201).send({ success: true, printer: created });
    }
  );

  fastify.patch(
    '/admin/studios/:studioId/printers/:printerId',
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
      const body = AdminUpdatePrinterRequestSchema.safeParse(req.body);
      if (!body.success) {
        return reply
          .status(400)
          .send({ statusCode: 400, code: 'VALIDATION_ERROR', message: 'Invalid update payload.' });
      }
      const db = getActiveDb();
      const existing = await findStudioPrinterById(db, sId.data, pId.data);
      if (!existing) {
        return reply
          .status(404)
          .send({ statusCode: 404, code: 'PRINTER_NOT_FOUND', message: 'Printer not found.' });
      }
      const effectiveColor = body.data.isColorSupported ?? existing.isColorSupported;
      const effectiveDuplex = body.data.duplexSupport ?? existing.duplexSupport;
      if (
        !effectiveColor &&
        (hasColorRates(body.data.printRates) ||
          body.data.printMode === 'color_only' ||
          body.data.printMode === 'both')
      ) {
        return reply
          .status(400)
          .send({ statusCode: 400, code: 'COLOR_NOT_SUPPORTED', message: 'Color not supported.' });
      }
      if (effectiveDuplex !== 'supported' && body.data.supportedDuplexSizes?.length) {
        return reply.status(400).send({
          statusCode: 400,
          code: 'DUPLEX_NOT_SUPPORTED',
          message: 'Duplex not supported.',
        });
      }
      const updated = await adminUpdatePrinterWithAudit(
        db,
        sId.data,
        pId.data,
        body.data,
        req.operator?.user.id || 'system'
      );
      return reply.status(200).send({ success: true, printer: updated });
    }
  );

  fastify.delete(
    '/admin/studios/:studioId/printers/:printerId',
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
      const deleted = await adminDeletePrinterWithAudit(
        getActiveDb(),
        sId.data,
        pId.data,
        req.operator?.user.id || 'system'
      );
      if (!deleted) {
        return reply
          .status(404)
          .send({ statusCode: 404, code: 'PRINTER_NOT_FOUND', message: 'Printer not found.' });
      }
      return reply.status(200).send({ success: true, printerId: pId.data });
    }
  );
};
