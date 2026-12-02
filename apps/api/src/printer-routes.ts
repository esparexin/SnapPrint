import { FastifyInstance } from 'fastify';
import { Db } from 'mongodb';
import { UpdatePrinterRoleRequestSchema } from '@snapprint/contracts';
import { generatePairingCode } from '@snapprint/domain';
import { rejectIfAdminManagedConfig } from './admin-config-guard.js';
import { getDb } from './db.js';
import { requireStudioPermission } from './plugins/authorization.js';
import { registerPrinterAgentRegistrationRoutes } from './printer-agent-registration-routes.js';
import { registerPrinterAgentRoutes } from './printer-agent-routes.js';
import { registerPrinterCapabilityRoutes } from './printer-capability-routes.js';
import { registerPrinterConfigRoutes } from './printer-config-routes.js';
import { registerPrinterDeviceRoutes } from './printer-device-routes.js';
import { registerPrinterJobRoutes } from './printer-job-routes.js';
import { requeuePrintJob } from './repositories/print-job-claim.repository.js';
import { computeStudioFleetAllowance } from './repositories/printer-allowance.repository.js';
import {
  createPairingKey,
  deleteStudioPrinter,
  listStudioPrintersWithLiveness,
  updateStudioPrinterRole,
} from './repositories/printer.repository.js';
import { StorageService } from './storage/storage-service.js';

export interface PrinterRoutesOptions {
  db?: Db;
  storage?: StorageService;
}

export async function printerRoutes(
  app: FastifyInstance,
  opts?: PrinterRoutesOptions
): Promise<void> {
  const getEffectiveDb = (): Db => opts?.db ?? getDb();

  // 1. Operator: Generate New Agent Pairing Key
  app.post<{ Params: { studioId: string } }>(
    '/studios/:studioId/agent/pairing-keys',
    { preHandler: [requireStudioPermission('manage_printers', getEffectiveDb)] },
    async (request, reply) => {
      const db = getEffectiveDb();
      const activeDev = await db
        .collection('agent_devices')
        .findOne({ studioId: request.params.studioId, status: 'active' });
      if (activeDev) {
        return reply.status(409).send({
          statusCode: 409,
          code: 'ACTIVE_DEVICE_ALREADY_BOUND',
          message:
            'An active PC Agent is already bound to this studio. Unbind it before generating a new pairing code.',
        });
      }
      const code = generatePairingCode();
      const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
      const created = await createPairingKey(
        db,
        request.params.studioId,
        code,
        expiresAt,
        request.operator?.user.id
      );
      return reply.status(201).send({
        code: created.code,
        studioId: created.studioId,
        expiresAt: created.expiresAt.toISOString(),
        status: created.status,
      });
    }
  );

  // 2. Operator: List Studio Printers & Fleet Allowance
  app.get<{ Params: { studioId: string } }>(
    '/studios/:studioId/printers',
    { preHandler: [requireStudioPermission('view_orders', getEffectiveDb)] },
    async (request, reply) => {
      const db = getEffectiveDb();
      const printers = await listStudioPrintersWithLiveness(db, request.params.studioId);
      const allowance = computeStudioFleetAllowance(
        printers,
        request.operator?.studio?.settings?.maxActivePrinters
      );
      return reply.send({
        allowance,
        adminManagedConfig: request.operator?.studio?.settings.adminManagedConfig ?? false,
        printers: printers.map((p) => ({
          id: p.id,
          studioId: p.studioId,
          name: p.name,
          driverName: p.driverName,
          role: p.role,
          isColorSupported: p.isColorSupported,
          supportedPaperSizes: p.supportedPaperSizes,
          duplexSupport: p.duplexSupport || 'unknown',
          supportedDuplexSizes: p.supportedDuplexSizes || [],
          capabilityProvenance: p.capabilityProvenance || 'unverified',
          status: p.status,
          isDefaultOsPrinter: p.isDefaultOsPrinter,
          isOsInstalled: p.isOsInstalled !== false,
          isEnabled: p.isEnabled !== false,
          portName: p.portName,
          manufacturer: p.manufacturer,
          model: p.model,
          telemetry: p.telemetry,
          assignmentType: p.assignmentType || 'agent_discovered',
          configLock: p.configLock,
          deviceId: p.deviceId,
          deviceHostname: p.deviceHostname,
          lastSeenAt: p.lastSeenAt.toISOString(),
          printRates: p.printRates,
        })),
      });
    }
  );

  // 3. Operator: Update Printer Role
  app.patch<{ Params: { studioId: string; printerId: string } }>(
    '/studios/:studioId/printers/:printerId/role',
    { preHandler: [requireStudioPermission('manage_printers', getEffectiveDb)] },
    async (request, reply) => {
      const db = getEffectiveDb();
      if (rejectIfAdminManagedConfig(request, reply)) return;
      const body = UpdatePrinterRoleRequestSchema.safeParse(request.body);
      if (!body.success) {
        return reply.status(400).send({
          statusCode: 400,
          code: 'VALIDATION_ERROR',
          message: 'Invalid printer role payload.',
        });
      }

      const updated = await updateStudioPrinterRole(
        db,
        request.params.studioId,
        request.params.printerId,
        body.data.role
      );

      if (!updated) {
        return reply.status(404).send({
          statusCode: 404,
          code: 'PRINTER_NOT_FOUND',
          message: 'Printer not found in this studio.',
        });
      }
      return reply.send({
        success: true,
        printerId: request.params.printerId,
        role: body.data.role,
      });
    }
  );

  // 4. Operator: Delete Printer from Fleet
  app.delete<{ Params: { studioId: string; printerId: string } }>(
    '/studios/:studioId/printers/:printerId',
    { preHandler: [requireStudioPermission('manage_printers', getEffectiveDb)] },
    async (request, reply) => {
      const db = getEffectiveDb();
      if (rejectIfAdminManagedConfig(request, reply)) return;
      const deleted = await deleteStudioPrinter(
        db,
        request.params.studioId,
        request.params.printerId
      );
      if (!deleted) {
        return reply.status(404).send({
          statusCode: 404,
          code: 'PRINTER_NOT_FOUND',
          message: 'Printer not found in this studio.',
        });
      }
      return reply.send({ success: true, printerId: request.params.printerId });
    }
  );

  // 5. Operator: Requeue Stalled/Failed Print Job
  app.post<{ Params: { studioId: string; jobId: string } }>(
    '/studios/:studioId/jobs/:jobId/requeue',
    { preHandler: [requireStudioPermission('manage_printers', getEffectiveDb)] },
    async (request, reply) => {
      const db = getEffectiveDb();
      const requeued = await requeuePrintJob(db, request.params.studioId, request.params.jobId);
      if (!requeued) {
        return reply.status(404).send({
          statusCode: 404,
          code: 'JOB_NOT_REQUEUEABLE',
          message: 'Job not found or not in stalled/failed state.',
        });
      }
      return reply.send({ success: true, jobId: request.params.jobId, status: requeued.status });
    }
  );

  await registerPrinterDeviceRoutes(app, opts);
  await registerPrinterAgentRoutes(app, opts);
  await registerPrinterAgentRegistrationRoutes(app, opts);
  await registerPrinterCapabilityRoutes(app, opts);
  await registerPrinterConfigRoutes(app, opts);
  await registerPrinterJobRoutes(app, opts);
}
