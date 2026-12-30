import { FastifyInstance } from 'fastify';
import { Db } from 'mongodb';
import {
  ConfirmPrinterCapabilityRequestSchema,
  ConfirmPrinterCapabilityResponseSchema,
  CreateCustomPaperSizeRequestSchema,
  CustomPaperSizeSchema,
  DeleteCustomPaperSizeResponseSchema,
  STANDARD_PAPER_CATALOGUE,
  StudioPaperSizesResponseSchema,
  ToggleCustomPaperSizeRequestSchema,
  ToggleCustomPaperSizeResponseSchema,
  UnbindDeviceRequestSchema,
  UnbindDeviceResponseSchema,
} from '@snapprint/contracts';
import { getDb } from './db.js';
import { requireStudioPermission } from './plugins/authorization.js';
import { unbindAgentDevice } from './repositories/agent-device.repository.js';
import {
  createCustomPaperSize,
  deleteCustomPaperSize,
  findCustomPaperSizeById,
  listCustomPaperSizes,
  toggleCustomPaperSize,
} from './repositories/custom-paper-size.repository.js';
import {
  confirmPrinterCapability,
  findStudioPrinterById,
} from './repositories/printer.repository.js';
import { findStudioDocumentById } from './repositories/studio.repository.js';

export interface PrinterCapabilityRoutesOptions {
  db?: Db;
}

export async function registerPrinterCapabilityRoutes(
  app: FastifyInstance,
  opts?: PrinterCapabilityRoutesOptions
): Promise<void> {
  const getEffectiveDb = (): Db => opts?.db ?? getDb();
  const sendErr = (
    reply: import('fastify').FastifyReply,
    statusCode: number,
    code: string,
    message: string
  ) => reply.status(statusCode).send({ statusCode, code, message });
  const notFound = (reply: import('fastify').FastifyReply, code: string, message: string) =>
    sendErr(reply, 404, code, message);

  // 1. Operator: Confirm Physical Printer Capability (Duplex, etc.)
  app.patch<{ Params: { studioId: string; printerId: string } }>(
    '/studios/:studioId/printers/:printerId/capabilities/confirm',
    { preHandler: [requireStudioPermission('manage_printers', getEffectiveDb)] },
    async (request, reply) => {
      const db = getEffectiveDb();
      const body = ConfirmPrinterCapabilityRequestSchema.safeParse(request.body);
      if (!body.success)
        return sendErr(
          reply,
          400,
          'VALIDATION_ERROR',
          'Invalid printer capability confirmation payload.'
        );
      const existing = await findStudioPrinterById(
        db,
        request.params.studioId,
        request.params.printerId
      );
      if (!existing)
        return notFound(reply, 'PRINTER_NOT_FOUND', 'Printer not found in this studio.');
      const updated = await confirmPrinterCapability(
        db,
        request.params.studioId,
        request.params.printerId,
        body.data.duplexSupport,
        body.data.supportedDuplexSizes
      );
      if (!updated)
        return notFound(reply, 'PRINTER_NOT_FOUND', 'Printer not found in this studio.');
      return reply.send(
        ConfirmPrinterCapabilityResponseSchema.parse({
          success: true,
          printerId: request.params.printerId,
          duplexSupport: body.data.duplexSupport,
          capabilityProvenance: 'manual_verified',
        })
      );
    }
  );

  // 2. Operator: Unbind Workstation Computer (Invalidates daemon & dissociates printers)
  app.post<{ Params: { studioId: string; deviceId: string } }>(
    '/studios/:studioId/devices/:deviceId/unbind',
    { preHandler: [requireStudioPermission('manage_printers', getEffectiveDb)] },
    async (request, reply) => {
      const db = getEffectiveDb();
      const body = UnbindDeviceRequestSchema.safeParse(request.body);
      if (!body.success)
        return sendErr(reply, 400, 'VALIDATION_ERROR', 'Unbind confirmation is required.');
      const unbound = await unbindAgentDevice(db, request.params.studioId, request.params.deviceId);
      if (!unbound)
        return notFound(
          reply,
          'DEVICE_NOT_FOUND',
          'Device not found in this studio or already unbound.'
        );
      return reply.send(
        UnbindDeviceResponseSchema.parse({
          success: true,
          deviceId: request.params.deviceId,
          status: 'unbound',
        })
      );
    }
  );

  // 3. Operator: List Standard & Studio Custom Paper Sizes
  app.get<{ Params: { studioId: string }; Querystring: { printerId?: string } }>(
    '/studios/:studioId/paper-sizes',
    { preHandler: [requireStudioPermission('view_orders', getEffectiveDb)] },
    async (request, reply) => {
      const db = getEffectiveDb();
      const [customSizes, studioDoc] = await Promise.all([
        listCustomPaperSizes(db, request.params.studioId, request.query.printerId),
        findStudioDocumentById(db, request.params.studioId),
      ]);
      const enabledSizes = studioDoc?.capabilities?.supportedPaperSizes?.length
        ? studioDoc.capabilities.supportedPaperSizes
        : ['A4'];
      return reply.send(
        StudioPaperSizesResponseSchema.parse({
          standard: STANDARD_PAPER_CATALOGUE,
          custom: customSizes,
          enabledSizes,
        })
      );
    }
  );

  // 4. Operator: Create Custom Paper Size
  app.post<{ Params: { studioId: string } }>(
    '/studios/:studioId/paper-sizes',
    { preHandler: [requireStudioPermission('manage_printers', getEffectiveDb)] },
    async (request, reply) => {
      const db = getEffectiveDb();
      const body = CreateCustomPaperSizeRequestSchema.safeParse(request.body);
      if (!body.success)
        return sendErr(reply, 400, 'VALIDATION_ERROR', 'Invalid custom paper size payload.');

      const printer = await findStudioPrinterById(db, request.params.studioId, body.data.printerId);
      if (!printer)
        return notFound(reply, 'PRINTER_NOT_FOUND', 'Printer not found in this studio.');

      const created = await createCustomPaperSize(db, request.params.studioId, body.data);
      return reply.status(201).send(CustomPaperSizeSchema.parse(created));
    }
  );

  // 5. Operator: Delete Custom Paper Size
  app.delete<{ Params: { studioId: string; id: string } }>(
    '/studios/:studioId/paper-sizes/:id',
    { preHandler: [requireStudioPermission('manage_printers', getEffectiveDb)] },
    async (request, reply) => {
      const db = getEffectiveDb();
      const { studioId, id } = request.params;
      const existingSize = await findCustomPaperSizeById(db, studioId, id);
      if (!existingSize)
        return notFound(reply, 'PAPER_SIZE_NOT_FOUND', 'Custom paper size not found.');
      const deleted = await deleteCustomPaperSize(db, studioId, id);
      if (!deleted) return notFound(reply, 'PAPER_SIZE_NOT_FOUND', 'Custom paper size not found.');
      return reply.send(DeleteCustomPaperSizeResponseSchema.parse({ success: true, id }));
    }
  );

  // 6. Operator: Toggle Custom Paper Size Enabled Status
  app.patch<{ Params: { studioId: string; id: string } }>(
    '/studios/:studioId/paper-sizes/:id/toggle',
    { preHandler: [requireStudioPermission('manage_printers', getEffectiveDb)] },
    async (request, reply) => {
      const db = getEffectiveDb();
      const { studioId, id } = request.params;
      const body = ToggleCustomPaperSizeRequestSchema.safeParse(request.body);
      if (!body.success)
        return sendErr(reply, 400, 'VALIDATION_ERROR', 'isEnabled must be a boolean.');
      const existingSize = await findCustomPaperSizeById(db, studioId, id);
      if (!existingSize)
        return notFound(reply, 'PAPER_SIZE_NOT_FOUND', 'Custom paper size not found.');
      const toggled = await toggleCustomPaperSize(db, studioId, id, body.data.isEnabled);
      if (!toggled) return notFound(reply, 'PAPER_SIZE_NOT_FOUND', 'Custom paper size not found.');
      return reply.send(
        ToggleCustomPaperSizeResponseSchema.parse({
          success: true,
          id,
          isEnabled: body.data.isEnabled,
        })
      );
    }
  );
}
