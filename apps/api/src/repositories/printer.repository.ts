import { Db } from 'mongodb';
import {
  CapabilityProvenance,
  DuplexSupport,
  PaperSize,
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
  role: PrinterRole;
  isColorSupported: boolean;
  supportedPaperSizes: PaperSize[];
  duplexSupport: DuplexSupport;
  supportedDuplexSizes: PaperSize[];
  capabilityProvenance: CapabilityProvenance;
  status: PrinterStatus;
  isDefaultOsPrinter: boolean;
  telemetry?: PrinterHardwareTelemetry;
  printRates?: StudioPrintRatesContract;
  deviceId?: string;
  lastSeenAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export { syncDiscoveredPrinters } from './printer-sync.repository.js';

export async function listStudioPrinters(
  db: Db,
  studioId: string
): Promise<StudioPrinterDocument[]> {
  return db.collection<StudioPrinterDocument>(PRINTERS_COLLECTION).find({ studioId }).toArray();
}

export async function listStudioPrintersWithLiveness(
  db: Db,
  studioId: string
): Promise<StudioPrinterDocument[]> {
  const cutoff = new Date(Date.now() - AGENT_HEARTBEAT_TIMEOUT_MS);
  const [printers, allStudioDevices] = await Promise.all([
    db.collection<StudioPrinterDocument>(PRINTERS_COLLECTION).find({ studioId }).toArray(),
    db
      .collection<AgentDeviceDocument>(AGENT_DEVICES_COLLECTION)
      .find({ studioId, status: 'active' })
      .toArray(),
  ]);

  if (allStudioDevices.length === 0) {
    return printers;
  }

  const onlineDeviceIds = new Set(
    allStudioDevices
      .filter((d) => d.lastHeartbeatAt && new Date(d.lastHeartbeatAt) >= cutoff)
      .map((d) => d.deviceId)
  );

  return printers.map((p) => ({
    ...p,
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

export async function updateStudioPrinterConfiguration(
  db: Db,
  studioId: string,
  printerId: string,
  config: {
    supportedPaperSizes?: PaperSize[];
    supportedDuplexSizes?: PaperSize[];
    printRates?: StudioPrintRatesContract;
  }
): Promise<StudioPrinterDocument | null> {
  const printer = await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .findOne({ studioId, id: printerId });
  if (!printer) return null;

  const now = new Date();
  const updateData: Partial<StudioPrinterDocument> = {
    updatedAt: now,
  };

  if (config.supportedPaperSizes && config.supportedPaperSizes.length > 0) {
    updateData.supportedPaperSizes = config.supportedPaperSizes;
  }
  if (config.supportedDuplexSizes !== undefined) {
    updateData.supportedDuplexSizes = config.supportedDuplexSizes;
  }
  if (config.printRates !== undefined) {
    const sanitizedRates: StudioPrintRatesContract = {};
    for (const [size, rates] of Object.entries(config.printRates)) {
      if (!rates) continue;
      const rateEntry: Record<string, { singleSidedMinor: number; doubleSidedMinor: number }> = {
        black_and_white: {
          singleSidedMinor: rates.black_and_white?.singleSidedMinor ?? 200,
          doubleSidedMinor:
            printer.duplexSupport === 'supported'
              ? (rates.black_and_white?.doubleSidedMinor ?? 300)
              : (rates.black_and_white?.singleSidedMinor ?? 200) * 2,
        },
      };
      if (printer.isColorSupported && rates.color) {
        rateEntry.color = {
          singleSidedMinor: rates.color.singleSidedMinor ?? 1000,
          doubleSidedMinor:
            printer.duplexSupport === 'supported'
              ? (rates.color.doubleSidedMinor ?? 1800)
              : (rates.color.singleSidedMinor ?? 1000) * 2,
        };
      }
      sanitizedRates[size as PaperSize] = rateEntry;
    }
    updateData.printRates = sanitizedRates;
  }

  await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .updateOne({ studioId, id: printerId }, { $set: updateData });

  return db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .findOne({ studioId, id: printerId });
}

export async function hasActivePrinterAssigned(db: Db, studioId: string): Promise<boolean> {
  const printers = await listStudioPrintersWithLiveness(db, studioId);
  return printers.some(
    (p) => (p.role === 'active_bw' || p.role === 'active_color') && p.status === 'online'
  );
}

export * from './agent-device.repository.js';
export * from './print-job.repository.js';
export * from './printer-allowance.repository.js';
