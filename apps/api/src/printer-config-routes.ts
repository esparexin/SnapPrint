import { FastifyInstance } from 'fastify';
import { Db } from 'mongodb';
import { UpdatePrinterConfigurationRequestSchema } from '@snapprint/contracts';
import { rejectIfAdminManagedConfig } from './admin-config-guard.js';
import { getDb } from './db.js';
import { requireStudioPermission } from './plugins/authorization.js';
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

  // Operator: Update Printer Configuration (Paper sizes, Duplex sizes & Print rates)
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

      // Capability bounding: reject color rates if printer does not support color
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
          isColorSupported: updated!.isColorSupported,
          supportedPaperSizes: updated!.supportedPaperSizes,
          duplexSupport: updated!.duplexSupport || 'unknown',
          supportedDuplexSizes: updated!.supportedDuplexSizes || [],
          capabilityProvenance: updated!.capabilityProvenance || 'unverified',
          status: updated!.status,
          isDefaultOsPrinter: updated!.isDefaultOsPrinter,
          deviceId: updated!.deviceId,
          lastSeenAt: updated!.lastSeenAt.toISOString(),
          printRates: updated!.printRates,
        },
      });
    }
  );
}
