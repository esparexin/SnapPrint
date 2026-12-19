import { FastifyInstance } from 'fastify';
import { Db } from 'mongodb';
import {
  AgentRegisteredPrintersResponseSchema,
  AgentRegisterPrintersRequestSchema,
} from '@snapprint/contracts';
import { getDb } from './db.js';
import { authenticateAgentDevice } from './plugins/agent-auth.js';
import {
  listStudioPrintersWithLiveness,
  optionalNonEmptyText,
  registerSelectedPrinters,
  unregisterAgentPrinter,
  updateDeviceHeartbeat,
} from './repositories/printer.repository.js';
import { emitStudioEvent } from './studio-events.js';

export interface PrinterAgentRegistrationRoutesOptions {
  db?: Db;
}

export async function registerPrinterAgentRegistrationRoutes(
  app: FastifyInstance,
  opts?: PrinterAgentRegistrationRoutesOptions
): Promise<void> {
  const getEffectiveDb = (): Db => opts?.db ?? getDb();

  // 1. Device Agent: List Authoritative Registered Printers for Studio/Device
  app.get('/agent/printers', async (request, reply) => {
    const db = getEffectiveDb();
    const device = await authenticateAgentDevice(request, reply, db);
    if (!device) return;

    const printers = await listStudioPrintersWithLiveness(db, device.studioId);
    return reply.send(
      AgentRegisteredPrintersResponseSchema.parse({
        deviceId: device.deviceId,
        studioId: device.studioId,
        printers: printers.map((p) => ({
          id: p.id,
          name: p.name,
          driverName: p.driverName,
          manufacturer: optionalNonEmptyText(p.manufacturer),
          model: optionalNonEmptyText(p.model),
          portName: optionalNonEmptyText(p.portName),
          role: p.role,
          printMode: p.printMode,
          status: p.status,
          isEnabled: p.isEnabled !== false,
          isOsInstalled: p.isOsInstalled !== false,
          isColorSupported: p.isColorSupported,
          duplexSupport: p.duplexSupport || 'unknown',
          supportedPaperSizes: p.supportedPaperSizes,
          isDefaultOsPrinter: p.isDefaultOsPrinter,
          deviceId: optionalNonEmptyText(p.deviceId),
          isOwnedByCurrentDevice: !p.deviceId || p.deviceId === device.deviceId,
          assignmentType: p.assignmentType || 'agent_discovered',
          telemetry: p.telemetry,
          lastSeenAt: p.lastSeenAt.toISOString(),
        })),
      })
    );
  });

  // 2. Device Agent: Register Operator-Selected Printers Only (No Auto-Pruning)
  app.post('/agent/printers/register', async (request, reply) => {
    const db = getEffectiveDb();
    const device = await authenticateAgentDevice(request, reply, db);
    if (!device) return;

    const body = AgentRegisterPrintersRequestSchema.safeParse(request.body);
    if (!body.success) {
      return reply.status(400).send({
        statusCode: 400,
        code: 'VALIDATION_ERROR',
        message: 'Invalid printer registration payload.',
      });
    }

    const registered = await registerSelectedPrinters(
      db,
      device.studioId,
      body.data.printers,
      device.deviceId
    );
    await updateDeviceHeartbeat(db, device.deviceId);
    if (registered.length > 0) {
      emitStudioEvent({ type: 'printer.status_changed', studioId: device.studioId });
    }

    return reply.status(200).send({
      success: true,
      registeredCount: registered.length,
      printers: registered.map((p) => ({
        id: p.id,
        name: p.name,
        role: p.role,
        status: p.status,
      })),
    });
  });

  // 3. Device Agent: Explicitly Remove/Unregister a Printer Without Uninstalling OS Driver
  app.delete<{ Params: { printerId: string } }>(
    '/agent/printers/:printerId',
    async (request, reply) => {
      const db = getEffectiveDb();
      const device = await authenticateAgentDevice(request, reply, db);
      if (!device) return;

      const result = await unregisterAgentPrinter(
        db,
        device.studioId,
        device.deviceId,
        request.params.printerId
      );
      if (!result.ok) {
        if (result.reason === 'DEVICE_MISMATCH') {
          return reply.status(403).send({
            statusCode: 403,
            code: 'PRINTER_OWNED_BY_OTHER_DEVICE',
            message: 'Printer is registered to another workstation.',
          });
        }
        return reply.status(404).send({
          statusCode: 404,
          code: 'PRINTER_NOT_FOUND',
          message: 'Printer not found in studio fleet.',
        });
      }
      emitStudioEvent({ type: 'printer.status_changed', studioId: device.studioId });
      return reply.send({ success: true, printerId: request.params.printerId });
    }
  );
}
