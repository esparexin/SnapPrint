import { Db } from 'mongodb';
import {
  DuplexSupport,
  PaperSize,
  PrinterRole,
  StudioFleetAllowance,
  StudioPrintersResponse,
  StudioPrintersResponseSchema,
} from '@snapprint/contracts';
import { normalizeStudioPrintRates } from '@snapprint/domain';
import {
  normalizePrinterDocument,
  PRINTERS_COLLECTION,
  StudioPrinterDocument,
} from './printer-liveness.repository.js';
import { optionalNonEmptyText } from './printer-sync-diff.js';
import { updateStudioPrinterConfiguration } from './printer-config.repository.js';

export * from './printer-liveness.repository.js';

export { optionalNonEmptyText } from './printer-sync-diff.js';
export {
  registerSelectedPrinters,
  syncDiscoveredPrinters,
  syncDiscoveredPrintersWithChanges,
  unregisterAgentPrinter,
} from './printer-sync.repository.js';

export async function updateStudioPrinterRole(
  db: Db,
  studioId: string,
  printerId: string,
  role: PrinterRole
): Promise<boolean> {
  const printer = await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .findOne({ studioId, id: printerId }, { projection: { _id: 0, isColorSupported: 1 } });
  if (!printer) return false;
  if (role === 'active_color' && !printer.isColorSupported) return false;

  const updated = await updateStudioPrinterConfiguration(db, studioId, printerId, { role });
  return Boolean(updated);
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
      .countDocuments({
        studioId,
        isEnabled: { $ne: false },
        role: { $in: ['primary', 'active_bw', 'active_color'] },
      });
    if (activeCount === 0) {
      const next = await db
        .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
        .findOne({ studioId, isEnabled: { $ne: false } }, { projection: { _id: 0, id: 1 } });
      if (next) {
        await db
          .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
          .updateOne({ studioId, id: next.id }, { $set: { role: 'primary', updatedAt: now } });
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
  const doc = await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .findOne({ studioId, id: printerId }, { projection: { _id: 0 } });
  return doc ? normalizePrinterDocument(doc) : null;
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

export function toOperatorPrinterListResponse(
  allowance: StudioFleetAllowance,
  printers: readonly StudioPrinterDocument[]
): StudioPrintersResponse {
  const hasLegacyFlatRates = (rates: unknown): boolean =>
    Boolean(
      rates &&
        typeof rates === 'object' &&
        !Array.isArray(rates) &&
        Object.values(rates as Record<string, unknown>).some((v) => typeof v === 'number')
    );
  const parsed = StudioPrintersResponseSchema.parse({
    allowance,
    printers: printers.map((p) => {
      const isLegacy = hasLegacyFlatRates(p.printRates);
      const normalizedRates =
        p.printRates !== undefined && !isLegacy
          ? normalizeStudioPrintRates(p.printRates)
          : undefined;
      return {
        id: p.id,
        studioId: p.studioId,
        name: p.name,
        driverName: p.driverName,
        role: p.role,
        printMode: p.printMode,
        isColorSupported: p.isColorSupported,
        supportedPaperSizes: p.supportedPaperSizes,
        duplexSupport: p.duplexSupport || 'unknown',
        supportedDuplexSizes: p.supportedDuplexSizes || [],
        capabilityProvenance: p.capabilityProvenance || 'unverified',
        status: p.status,
        isDefaultOsPrinter: p.isDefaultOsPrinter,
        isOsInstalled: p.isOsInstalled !== false,
        isEnabled: p.isEnabled !== false,
        portName: optionalNonEmptyText(p.portName),
        manufacturer: optionalNonEmptyText(p.manufacturer),
        model: optionalNonEmptyText(p.model),
        telemetry: p.telemetry ?? undefined,
        assignmentType: p.assignmentType || 'agent_discovered',
        deviceId: optionalNonEmptyText(p.deviceId),
        deviceHostname: optionalNonEmptyText(p.deviceHostname),
        lastSeenAt: p.lastSeenAt.toISOString(),
        ...(normalizedRates !== undefined ? { printRates: normalizedRates } : {}),
      };
    }),
  });
  return {
    ...parsed,
    printers: parsed.printers.map((parsedPrinter, idx) => {
      const rawRates = printers[idx]?.printRates;
      return rawRates !== undefined && hasLegacyFlatRates(rawRates)
        ? ({ ...parsedPrinter, printRates: rawRates } as (typeof parsed.printers)[number])
        : parsedPrinter;
    }),
  };
}

export function toOperatorPrinterResponse(updated: StudioPrinterDocument) {
  const rates =
    updated.printRates !== undefined ? normalizeStudioPrintRates(updated.printRates) : undefined;
  return {
    id: updated.id,
    studioId: updated.studioId,
    name: updated.name,
    driverName: updated.driverName,
    role: updated.role,
    printMode: updated.printMode,
    isColorSupported: updated.isColorSupported,
    supportedPaperSizes: updated.supportedPaperSizes,
    duplexSupport: updated.duplexSupport || 'unknown',
    supportedDuplexSizes: updated.supportedDuplexSizes || [],
    capabilityProvenance: updated.capabilityProvenance || 'unverified',
    status: updated.status,
    isDefaultOsPrinter: updated.isDefaultOsPrinter,
    isEnabled: updated.isEnabled !== false,
    deviceId: optionalNonEmptyText(updated.deviceId),
    lastSeenAt: updated.lastSeenAt.toISOString(),
    ...(rates !== undefined ? { printRates: rates } : {}),
  };
}

export * from './agent-device.repository.js';
export * from './print-job.repository.js';
export {
  autoDispatchOrderPrintJobs,
  resetFailedPrintJobsForOrder,
} from './print-job-dispatch.repository.js';
export * from './printer-allowance.repository.js';
export { updateStudioPrinterConfiguration } from './printer-config.repository.js';
