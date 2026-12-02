import { Db } from 'mongodb';
import {
  CapabilityProvenance,
  DuplexSupport,
  PaperSize,
  PrinterAssignmentType,
  PrinterConfigLock,
  PrinterHardwareTelemetry,
  PrinterPrintMode,
  PrinterRole,
  PrinterStatus,
  StudioPrintRatesContract,
} from '@snapprint/contracts';
import { normalizePrinterRole, resolveEffectivePrintMode } from '@snapprint/domain';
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
  printMode?: PrinterPrintMode;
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

export function normalizePrinterDocument(p: StudioPrinterDocument): StudioPrinterDocument {
  return {
    ...p,
    role: normalizePrinterRole(p.role),
    printMode: resolveEffectivePrintMode(p),
    isEnabled: p.isEnabled !== false,
  };
}

export async function listStudioPrinters(
  db: Db,
  studioId: string
): Promise<StudioPrinterDocument[]> {
  const docs = await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .find({ studioId }, { projection: { _id: 0 } })
    .toArray();
  return docs.map(normalizePrinterDocument);
}

export async function listStudioPrintersWithLiveness(
  db: Db,
  studioId: string
): Promise<StudioPrinterDocument[]> {
  const cutoff = new Date(Date.now() - AGENT_HEARTBEAT_TIMEOUT_MS);
  const [rawPrinters, allStudioDevices] = await Promise.all([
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

  const printers = rawPrinters.map(normalizePrinterDocument);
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

  return printers.map((p) => {
    const isDeviceOnline = p.deviceId ? onlineDeviceIds.has(p.deviceId) : onlineDeviceIds.size > 0;
    return {
      ...p,
      ...(p.deviceId && hostByDeviceId.has(p.deviceId)
        ? { deviceHostname: hostByDeviceId.get(p.deviceId) }
        : {}),
      // Preserve online, busy, error, or offline when agent device heartbeat is active.
      status: isDeviceOnline ? p.status : 'offline',
    };
  });
}
