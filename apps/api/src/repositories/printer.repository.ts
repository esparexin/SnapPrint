import { Db } from 'mongodb';
import { DuplexSupport, PaperSize, PrinterRole } from '@snapprint/contracts';
import { normalizePrinterRole } from '@snapprint/domain';
import {
  normalizePrinterDocument,
  PRINTERS_COLLECTION,
  StudioPrinterDocument,
} from './printer-liveness.repository.js';

export * from './printer-liveness.repository.js';

export {
  registerSelectedPrinters,
  syncDiscoveredPrinters,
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
    .findOne({ studioId, id: printerId }, { projection: { _id: 0 } });
  if (!printer) return false;
  if (role === 'active_color' && !printer.isColorSupported) return false;

  const canonicalRole = normalizePrinterRole(role);
  const updateData: Partial<StudioPrinterDocument> = {
    role: canonicalRole,
    updatedAt: new Date(),
  };

  const res = await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .updateOne({ studioId, id: printerId }, { $set: updateData });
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

export * from './agent-device.repository.js';
export * from './print-job.repository.js';
export {
  autoDispatchOrderPrintJobs,
  resetFailedPrintJobsForOrder,
} from './print-job-dispatch.repository.js';
export * from './printer-allowance.repository.js';
export { updateStudioPrinterConfiguration } from './printer-config.repository.js';
