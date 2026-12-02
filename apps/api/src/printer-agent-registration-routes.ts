import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { Db } from 'mongodb';
import { AgentRegisterPrintersRequestSchema } from '@snapprint/contracts';
import { getDb } from './db.js';
import {
  findActiveOrUnboundDevice,
  listStudioPrintersWithLiveness,
  registerSelectedPrinters,
  unregisterAgentPrinter,
  updateDeviceHeartbeat,
} from './repositories/printer.repository.js';
import { findStudioById } from './repositories/studio.repository.js';

export interface PrinterAgentRegistrationRoutesOptions {
  db?: Db;
}

async function authenticateDevice(request: FastifyRequest, reply: FastifyReply, db: Db) {
  const token = request.headers['x-device-token'] as string | undefined;
  if (!token) {
    reply.status(401).send({
      statusCode: 401,
      code: 'DEVICE_UNAUTHORIZED',
      message: 'Missing x-device-token header.',
    });
    return null;
  }
  const { device, isUnbound } = await findActiveOrUnboundDevice(db, token);
  if (isUnbound) {
    reply.status(401).send({
      statusCode: 401,
      code: 'DEVICE_UNBOUND',
      message: 'This workstation was unbound by the operator.',
    });
    return null;
  }
  if (!device) {
    reply.status(401).send({
      statusCode: 401,
      code: 'DEVICE_UNAUTHORIZED',
      message: 'Invalid or revoked device token.',
    });
    return null;
  }
  return device;
}

export async function registerPrinterAgentRegistrationRoutes(
  app: FastifyInstance,
  opts?: PrinterAgentRegistrationRoutesOptions
): Promise<void> {
  const getEffectiveDb = (): Db => opts?.db ?? getDb();

  // 1. Device Agent: List Authoritative Registered Printers for Studio/Device
  app.get('/agent/printers', async (request, reply) => {
    const db = getEffectiveDb();
    const device = await authenticateDevice(request, reply, db);
    if (!device) return;

    const printers = await listStudioPrintersWithLiveness(db, device.studioId);
    return reply.send({
      deviceId: device.deviceId,
      studioId: device.studioId,
      printers: printers.map((p) => ({
        id: p.id,
        name: p.name,
        driverName: p.driverName,
        manufacturer: p.manufacturer,
        model: p.model,
        portName: p.portName,
        role: p.role,
        printMode: p.printMode,
        status: p.status,
        isEnabled: p.isEnabled !== false,
        isOsInstalled: p.isOsInstalled !== false,
        isColorSupported: p.isColorSupported,
        duplexSupport: p.duplexSupport || 'unknown',
        supportedPaperSizes: p.supportedPaperSizes,
        isDefaultOsPrinter: p.isDefaultOsPrinter,
        deviceId: p.deviceId,
        isOwnedByCurrentDevice: !p.deviceId || p.deviceId === device.deviceId,
        assignmentType: p.assignmentType || 'agent_discovered',
        configLock: p.configLock,
        telemetry: p.telemetry,
        lastSeenAt: p.lastSeenAt.toISOString(),
      })),
    });
  });

  // 2. Device Agent: Register Operator-Selected Printers Only (No Auto-Pruning)
  app.post('/agent/printers/register', async (request, reply) => {
    const db = getEffectiveDb();
    const device = await authenticateDevice(request, reply, db);
    if (!device) return;

    const studio = await findStudioById(db, device.studioId);
    if (studio?.settings?.adminManagedConfig) {
      return reply.status(403).send({
        statusCode: 403,
        code: 'ADMIN_CONFIG_LOCKED',
        message: 'Studio printer fleet configuration is managed by the Platform Administrator.',
      });
    }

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
      const device = await authenticateDevice(request, reply, db);
      if (!device) return;

      const studio = await findStudioById(db, device.studioId);
      if (studio?.settings?.adminManagedConfig) {
        return reply.status(403).send({
          statusCode: 403,
          code: 'ADMIN_CONFIG_LOCKED',
          message: 'Studio printer fleet configuration is managed by the Platform Administrator.',
        });
      }

      const result = await unregisterAgentPrinter(
        db,
        device.studioId,
        device.deviceId,
        request.params.printerId
      );
      if (!result.ok) {
        if (result.reason === 'LOCKED') {
          return reply.status(403).send({
            statusCode: 403,
            code: 'ADMIN_CONFIG_LOCKED',
            message: 'This printer configuration is locked by the Platform Administrator.',
          });
        }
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
      return reply.send({ success: true, printerId: request.params.printerId });
    }
  );
}
