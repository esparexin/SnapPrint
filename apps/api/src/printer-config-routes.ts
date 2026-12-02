import { FastifyInstance } from 'fastify';
import { Db } from 'mongodb';
import {
  UpdateCustomPaperSizeRequestSchema,
  UpdatePrinterConfigurationRequestSchema,
} from '@snapprint/contracts';
import { normalizePrinterRole } from '@snapprint/domain';
import { rejectIfAdminManagedConfig } from './admin-config-guard.js';
import { getDb } from './db.js';
import { requireStudioPermission } from './plugins/authorization.js';
import { updateCustomPaperSize } from './repositories/custom-paper-size.repository.js';
import { getStudioFleetAllowance } from './repositories/printer-allowance.repository.js';
import {
  findStudioPrinterById,
  updateStudioPrinterConfiguration,
} from './repositories/printer.repository.js';

export interface PrinterConfigRoutesOptions {
  db?: Db;
}

export async function registerPrinterConfigRoutes(
  app: FastifyInstance,
  opts?: PrinterConfigRoutesOptions
): Promise<void> {
  const getEffectiveDb = (): Db => opts?.db ?? getDb();

  // Operator: Update Printer Configuration (Print Mode, Role, Enabled, Paper sizes & Print rates)
  app.patch<{ Params: { studioId: string; printerId: string } }>(
    '/studios/:studioId/printers/:printerId/configuration',
    { preHandler: [requireStudioPermission('manage_printers', getEffectiveDb)] },
    async (request, reply) => {
      const db = getEffectiveDb();
      if (rejectIfAdminManagedConfig(request, reply)) return;
      const body = UpdatePrinterConfigurationRequestSchema.safeParse(request.body);
      if (!body.success) {
        return reply.status(400).send({
          statusCode: 400,
          code: 'VALIDATION_ERROR',
          message: 'Invalid printer configuration payload.',
          issues: body.error.issues,
        });
      }

      const existing = await findStudioPrinterById(
        db,
        request.params.studioId,
        request.params.printerId
      );
      if (!existing) {
        return reply.status(404).send({
          statusCode: 404,
          code: 'PRINTER_NOT_FOUND',
          message: 'Printer not found in this studio.',
        });
      }

      // Capability bounding: reject color printMode or color rates if hardware is monochrome
      if (
        !existing.isColorSupported &&
        (body.data.printMode === 'color_only' || body.data.printMode === 'both')
      ) {
        return reply.status(400).send({
          statusCode: 400,
          code: 'COLOR_NOT_SUPPORTED',
          message: 'This printer hardware does not support color printing.',
        });
      }
      if (
        !existing.isColorSupported &&
        body.data.printRates &&
        Object.values(body.data.printRates).some((r) => r && 'color' in r && r.color !== undefined)
      ) {
        return reply.status(400).send({
          statusCode: 400,
          code: 'COLOR_NOT_SUPPORTED',
          message: 'This printer does not support color printing.',
        });
      }

      // Capability bounding: reject duplex paper sizes if printer does not support duplex
      if (
        existing.duplexSupport !== 'supported' &&
        body.data.supportedDuplexSizes &&
        body.data.supportedDuplexSizes.length > 0
      ) {
        return reply.status(400).send({
          statusCode: 400,
          code: 'DUPLEX_NOT_SUPPORTED',
          message: 'This printer does not support duplex printing.',
        });
      }

      // Enforce optional maxActivePrinters allowance when enabling or promoting to primary
      const nextEnabled = body.data.isEnabled ?? existing.isEnabled !== false;
      const nextRole = body.data.role ? normalizePrinterRole(body.data.role) : existing.role;
      const wasActivePrimary =
        existing.isEnabled !== false && normalizePrinterRole(existing.role) === 'primary';
      const willBeActivePrimary = nextEnabled && nextRole === 'primary';
      if (!wasActivePrimary && willBeActivePrimary) {
        const allowance = await getStudioFleetAllowance(db, request.params.studioId);
        if (allowance.isLimitReached) {
          return reply.status(409).send({
            statusCode: 409,
            code: 'FLEET_LIMIT_REACHED',
            message: 'Maximum active primary printer limit reached for this studio.',
          });
        }
      }

      const updated = await updateStudioPrinterConfiguration(
        db,
        request.params.studioId,
        request.params.printerId,
        body.data
      );

      return reply.send({
        success: true,
        printer: {
          id: updated!.id,
          studioId: updated!.studioId,
          name: updated!.name,
          driverName: updated!.driverName,
          role: updated!.role,
          printMode: updated!.printMode,
          isColorSupported: updated!.isColorSupported,
          supportedPaperSizes: updated!.supportedPaperSizes,
          duplexSupport: updated!.duplexSupport || 'unknown',
          supportedDuplexSizes: updated!.supportedDuplexSizes || [],
          capabilityProvenance: updated!.capabilityProvenance || 'unverified',
          status: updated!.status,
          isDefaultOsPrinter: updated!.isDefaultOsPrinter,
          isEnabled: updated!.isEnabled !== false,
          deviceId: updated!.deviceId,
          lastSeenAt: updated!.lastSeenAt.toISOString(),
          printRates: updated!.printRates,
        },
      });
    }
  );

  // Operator: Update Custom Paper Size (Name, Dimensions, Unit)
  app.patch<{ Params: { studioId: string; id: string } }>(
    '/studios/:studioId/paper-sizes/:id',
    { preHandler: [requireStudioPermission('manage_printers', getEffectiveDb)] },
    async (request, reply) => {
      const db = getEffectiveDb();
      if (rejectIfAdminManagedConfig(request, reply, 'Paper sizes')) return;
      const body = UpdateCustomPaperSizeRequestSchema.safeParse(request.body);
      if (!body.success) {
        return reply.status(400).send({
          statusCode: 400,
          code: 'VALIDATION_ERROR',
          message: 'Invalid custom paper size update payload.',
        });
      }
      const updated = await updateCustomPaperSize(
        db,
        request.params.studioId,
        request.params.id,
        body.data
      );
      if (!updated) {
        return reply.status(404).send({
          statusCode: 404,
          code: 'PAPER_SIZE_NOT_FOUND',
          message: 'Custom paper size not found.',
        });
      }
      return reply.send(updated);
    }
  );
}
