import { FastifyInstance } from 'fastify';
import { Db } from 'mongodb';
import {
  DeleteDeviceResponseSchema,
  RevokeDeviceResponseSchema,
  StudioDevicesResponseSchema,
} from '@snapprint/contracts';
import { getDb } from './db.js';
import { requireStudioPermission } from './plugins/authorization.js';
import {
  deleteAgentDevice,
  listStudioDevices,
  optionalNonEmptyText,
  revokeAgentDevice,
} from './repositories/printer.repository.js';

export interface PrinterDeviceRoutesOptions {
  db?: Db;
}

export async function registerPrinterDeviceRoutes(
  app: FastifyInstance,
  opts?: PrinterDeviceRoutesOptions
): Promise<void> {
  const getEffectiveDb = (): Db => opts?.db ?? getDb();

  // 1. Operator: List Fleet Devices & Online Status
  app.get<{ Params: { studioId: string } }>(
    '/studios/:studioId/devices',
    { preHandler: [requireStudioPermission('manage_printers', getEffectiveDb)] },
    async (request, reply) => {
      const db = getEffectiveDb();
      const devices = await listStudioDevices(db, request.params.studioId);
      const now = Date.now();
      return reply.send(
        StudioDevicesResponseSchema.parse({
          devices: devices.map((d) => ({
            deviceId: d.deviceId,
            studioId: d.studioId,
            hostname: d.hostname,
            osPlatform: d.osPlatform,
            agentVersion: d.agentVersion,
            status: d.status,
            boundUserId: optionalNonEmptyText(d.boundUserId),
            workstationLabel: optionalNonEmptyText(d.workstationLabel),
            isOnline:
              now - new Date(d.lastHeartbeatAt).getTime() < 120_000 && d.status === 'active',
            lastHeartbeatAt: new Date(d.lastHeartbeatAt).toISOString(),
            createdAt: new Date(d.createdAt).toISOString(),
          })),
        })
      );
    }
  );

  // 2. Operator: Revoke Agent Device
  app.post<{ Params: { studioId: string; deviceId: string } }>(
    '/studios/:studioId/devices/:deviceId/revoke',
    { preHandler: [requireStudioPermission('manage_printers', getEffectiveDb)] },
    async (request, reply) => {
      const db = getEffectiveDb();
      const revoked = await revokeAgentDevice(db, request.params.studioId, request.params.deviceId);
      if (!revoked) {
        return reply.status(404).send({
          statusCode: 404,
          code: 'DEVICE_NOT_FOUND',
          message: 'Device not found in this studio.',
        });
      }
      return reply.send(
        RevokeDeviceResponseSchema.parse({
          success: true,
          deviceId: request.params.deviceId,
          status: 'revoked',
        })
      );
    }
  );

  // 3. Operator: Delete Agent Device Workstation
  app.delete<{ Params: { studioId: string; deviceId: string } }>(
    '/studios/:studioId/devices/:deviceId',
    { preHandler: [requireStudioPermission('manage_printers', getEffectiveDb)] },
    async (request, reply) => {
      const db = getEffectiveDb();
      const deleted = await deleteAgentDevice(db, request.params.studioId, request.params.deviceId);
      if (!deleted) {
        return reply.status(404).send({
          statusCode: 404,
          code: 'DEVICE_NOT_FOUND',
          message: 'Device not found in this studio.',
        });
      }
      return reply.send(
        DeleteDeviceResponseSchema.parse({ success: true, deviceId: request.params.deviceId })
      );
    }
  );
}
