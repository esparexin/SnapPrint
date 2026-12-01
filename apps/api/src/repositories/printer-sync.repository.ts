import { Db } from 'mongodb';
import { DiscoveredPrinter, PrinterRole } from '@snapprint/contracts';
import { PRINTERS_COLLECTION, StudioPrinterDocument } from './printer.repository.js';

export async function syncDiscoveredPrinters(
  db: Db,
  studioId: string,
  printers: DiscoveredPrinter[],
  deviceId?: string
): Promise<void> {
  const now = new Date();
  const allowVirtual =
    process.env.SNAPPRINT_ALLOW_VIRTUAL_PRINTERS === '1' ||
    process.env.SNAPPRINT_ALLOW_VIRTUAL_PRINTERS === 'true';

  const spamRegex = /anydesk|onenote|xps document|fax|cutepdf|adobe pdf|virtual print/i;
  const pdfRegex = /print to pdf/i;

  const nonSpamPrinters = printers.filter(
    (p) => !spamRegex.test(`${p.name} ${p.driverName || ''}`)
  );
  const physicalOnly = nonSpamPrinters.filter(
    (p) => !pdfRegex.test(`${p.name} ${p.driverName || ''}`)
  );

  const eligiblePrinters =
    physicalOnly.length > 0 && !allowVirtual ? physicalOnly : nonSpamPrinters;
  const deleteRegex =
    physicalOnly.length > 0 && !allowVirtual
      ? /anydesk|print to pdf|onenote|xps document|fax|cutepdf|adobe pdf|virtual print/i
      : spamRegex;

  await db.collection<StudioPrinterDocument>(PRINTERS_COLLECTION).deleteMany({
    studioId,
    $or: [{ name: { $regex: deleteRegex } }, { driverName: { $regex: deleteRegex } }],
  });

  const eligiblePrinterIds = eligiblePrinters.map((p) => p.printerId);
  if (deviceId) {
    await db.collection<StudioPrinterDocument>(PRINTERS_COLLECTION).deleteMany({
      studioId,
      deviceId,
      assignmentType: { $ne: 'admin_assigned' },
      id: { $nin: eligiblePrinterIds },
    });
  }

  for (const p of eligiblePrinters) {
    const existing = await db
      .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
      .findOne({ studioId, id: p.printerId });

    const isManualVerified =
      existing?.capabilityProvenance === 'manual_verified' ||
      Boolean(existing?.configLock?.capabilitiesLocked);
    const isPaperSizesLocked = Boolean(existing?.configLock?.paperSizesLocked);
    const existingCustomSizes =
      existing?.supportedPaperSizes?.filter((s) => typeof s === 'string' && s.startsWith('cps_')) ??
      [];
    const mergedSupportedPaperSizes =
      isPaperSizesLocked && existing?.supportedPaperSizes?.length
        ? existing.supportedPaperSizes
        : Array.from(new Set([...p.supportedPaperSizes, ...existingCustomSizes]));

    const pFields: Partial<StudioPrinterDocument> = {
      name: p.name,
      driverName: p.driverName,
      isColorSupported: isManualVerified ? existing!.isColorSupported : p.isColorSupported,
      supportedPaperSizes: mergedSupportedPaperSizes,
      duplexSupport: isManualVerified ? existing!.duplexSupport : (p.duplexSupport ?? 'unknown'),
      supportedDuplexSizes: isManualVerified
        ? existing!.supportedDuplexSizes
        : (p.supportedDuplexSizes ?? []),
      capabilityProvenance: isManualVerified
        ? 'manual_verified'
        : (p.capabilityProvenance ?? 'unverified'),
      status: p.status,
      isDefaultOsPrinter: p.isDefaultOsPrinter,
      isEnabled: existing?.isEnabled ?? true,
      telemetry: p.telemetry,
      deviceId: p.deviceId || deviceId || existing?.deviceId,
      lastSeenAt: now,
      updatedAt: now,
    };

    if (existing) {
      await db
        .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
        .updateOne({ studioId, id: p.printerId }, { $set: pFields });
    } else {
      await db.collection<StudioPrinterDocument>(PRINTERS_COLLECTION).insertOne({
        id: p.printerId,
        studioId,
        role: 'standby',
        ...pFields,
        createdAt: now,
      } as StudioPrinterDocument);
    }
  }

  const activeCount = await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .countDocuments({
      studioId,
      role: { $in: ['active_bw', 'active_color'] },
    });
  if (activeCount === 0 && eligiblePrinters.length > 0) {
    const target = eligiblePrinters.find((p) => p.isDefaultOsPrinter) || eligiblePrinters[0];
    const targetRole: PrinterRole = target.isColorSupported ? 'active_color' : 'active_bw';
    await db
      .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
      .updateOne(
        { studioId, id: target.printerId },
        { $set: { role: targetRole, updatedAt: now } }
      );
  }
}
