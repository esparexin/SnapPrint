import { Db } from 'mongodb';
import {
  CapabilityProvenance,
  DuplexSupport,
  PaperSize,
  PrinterAssignmentType,
  PrinterConfigLock,
  PrinterHardwareTelemetry,
  PrinterRole,
  PrinterStatus,
  StudioPrintRatesContract,
} from '@snapprint/contracts';
import {
  AGENT_DEVICES_COLLECTION,
  AgentDeviceDocument,
  AGENT_HEARTBEAT_TIMEOUT_MS,
} from './agent-device.repository.js';

export const PRINTERS_COLLECTION = 'studio_printers';

export interface StudioPrinterDocument {
  id: string;
  studioId: string;
  name: string;
  driverName: string;
  manufacturer?: string;
  model?: string;
  portName?: string;
  role: PrinterRole;
  isColorSupported: boolean;
  supportedPaperSizes: PaperSize[];
  duplexSupport: DuplexSupport;
  supportedDuplexSizes: PaperSize[];
  capabilityProvenance: CapabilityProvenance;
  status: PrinterStatus;
  isDefaultOsPrinter: boolean;
  isOsInstalled?: boolean;
  isEnabled?: boolean;
  assignmentType?: PrinterAssignmentType;
  configLock?: PrinterConfigLock;
  telemetry?: PrinterHardwareTelemetry;
  printRates?: StudioPrintRatesContract;
  deviceId?: string;
  deviceHostname?: string;
  lastSeenAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export {
  registerSelectedPrinters,
  syncDiscoveredPrinters,
  unregisterAgentPrinter,
} from './printer-sync.repository.js';

export async function listStudioPrinters(
  db: Db,
  studioId: string
): Promise<StudioPrinterDocument[]> {
  return db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .find({ studioId }, { projection: { _id: 0 } })
    .toArray();
}

export async function listStudioPrintersWithLiveness(
  db: Db,
  studioId: string
): Promise<StudioPrinterDocument[]> {
  const cutoff = new Date(Date.now() - AGENT_HEARTBEAT_TIMEOUT_MS);
  const [printers, allStudioDevices] = await Promise.all([
    db
      .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
      .find({ studioId }, { projection: { _id: 0 } })
      .toArray(),
    db
      .collection<AgentDeviceDocument>(AGENT_DEVICES_COLLECTION)
      .find(
        { studioId },
        {
          projection: {
            _id: 0,
            deviceId: 1,
            status: 1,
            lastHeartbeatAt: 1,
            hostname: 1,
            workstationLabel: 1,
          },
        }
      )
      .toArray(),
  ]);

  if (allStudioDevices.length === 0) {
    return printers;
  }

  const hostByDeviceId = new Map<string, string>();
  const onlineDeviceIds = new Set<string>();
  for (const d of allStudioDevices) {
    const label = d.workstationLabel || d.hostname;
    if (d.deviceId && label) hostByDeviceId.set(d.deviceId, label);
    if (d.status === 'active' && d.lastHeartbeatAt && new Date(d.lastHeartbeatAt) >= cutoff) {
      onlineDeviceIds.add(d.deviceId);
    }
  }

  return printers.map((p) => ({
    ...p,
    ...(p.deviceId && hostByDeviceId.has(p.deviceId)
      ? { deviceHostname: hostByDeviceId.get(p.deviceId) }
      : {}),
    status:
      p.status === 'online' &&
      (p.deviceId ? onlineDeviceIds.has(p.deviceId) : onlineDeviceIds.size > 0)
        ? 'online'
        : 'offline',
  }));
}

export async function updateStudioPrinterRole(
  db: Db,
  studioId: string,
  printerId: string,
  role: PrinterRole
): Promise<boolean> {
  const printer = await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .findOne({ studioId, id: printerId });
  if (!printer) return false;
  if (role === 'active_color' && !printer.isColorSupported) return false;

  const now = new Date();
  const res = await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .updateOne({ studioId, id: printerId }, { $set: { role, updatedAt: now } });
  return res.matchedCount > 0;
}

export async function deleteStudioPrinter(
  db: Db,
  studioId: string,
  printerId: string
): Promise<boolean> {
  const res = await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .deleteOne({ studioId, id: printerId });

  if (res.deletedCount > 0) {
    const now = new Date();
    await db.collection('print_jobs').updateMany(
      { studioId, targetPrinterId: printerId, status: 'pending' },
      {
        $set: {
          status: 'failed',
          errorMessage: 'PRINTER_NOT_FOUND: Target printer was removed from studio fleet.',
          updatedAt: now,
        },
      }
    );

    const activeCount = await db
      .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
      .countDocuments({ studioId, role: { $in: ['active_bw', 'active_color'] } });
    if (activeCount === 0) {
      const next = await db
        .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
        .findOne({ studioId });
      if (next) {
        const nextRole: PrinterRole = next.isColorSupported ? 'active_color' : 'active_bw';
        await db
          .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
          .updateOne({ studioId, id: next.id }, { $set: { role: nextRole, updatedAt: now } });
      }
    }
    return true;
  }
  return false;
}

export async function findStudioPrinterById(
  db: Db,
  studioId: string,
  printerId: string
): Promise<StudioPrinterDocument | null> {
  return db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .findOne({ studioId, id: printerId });
}

export async function confirmPrinterCapability(
  db: Db,
  studioId: string,
  printerId: string,
  duplexSupport: DuplexSupport,
  supportedDuplexSizes?: PaperSize[]
): Promise<boolean> {
  const updateData: Partial<StudioPrinterDocument> = {
    duplexSupport,
    capabilityProvenance: 'manual_verified',
    updatedAt: new Date(),
    ...(supportedDuplexSizes?.length ? { supportedDuplexSizes } : {}),
  };
  const res = await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .updateOne({ studioId, id: printerId }, { $set: updateData });
  return res.matchedCount > 0;
}

export * from './agent-device.repository.js';
export * from './print-job.repository.js';
export * from './printer-allowance.repository.js';
export { updateStudioPrinterConfiguration } from './printer-config.repository.js';
