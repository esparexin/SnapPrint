import crypto from 'node:crypto';
import { Db } from 'mongodb';
import {
  AdminCreatePrinterRequest,
  AdminUpdatePrinterRequest,
  PaperSize,
  PrinterRole,
  StudioPrintRatesContract,
} from '@snapprint/contracts';
import { PRINTERS_COLLECTION, StudioPrinterDocument } from './printer.repository.js';

export function sanitizePrinterRates(
  rawRates: StudioPrintRatesContract,
  isColorSupported: boolean,
  isDuplexSupported: boolean
): StudioPrintRatesContract {
  const sanitizedRates: StudioPrintRatesContract = {};
  for (const [size, rates] of Object.entries(rawRates)) {
    if (!rates) continue;
    const rateEntry: Record<string, { singleSidedMinor: number; doubleSidedMinor: number }> = {
      black_and_white: {
        singleSidedMinor: rates.black_and_white?.singleSidedMinor ?? 200,
        doubleSidedMinor: isDuplexSupported
          ? (rates.black_and_white?.doubleSidedMinor ?? 300)
          : (rates.black_and_white?.singleSidedMinor ?? 200) * 2,
      },
    };
    if (isColorSupported && rates.color) {
      rateEntry.color = {
        singleSidedMinor: rates.color.singleSidedMinor ?? 1000,
        doubleSidedMinor: isDuplexSupported
          ? (rates.color.doubleSidedMinor ?? 1800)
          : (rates.color.singleSidedMinor ?? 1000) * 2,
      };
    }
    sanitizedRates[size as PaperSize] = rateEntry;
  }
  return sanitizedRates;
}

export async function createAdminStudioPrinter(
  db: Db,
  studioId: string,
  input: AdminCreatePrinterRequest,
  actorId: string
): Promise<StudioPrinterDocument> {
  const now = new Date();
  const id = `prn_${crypto.randomBytes(6).toString('hex')}`;
  const isColor = Boolean(input.isColorSupported);
  const duplexSupport = input.duplexSupport ?? 'unsupported';
  const role = input.role === 'active_color' && !isColor ? 'active_bw' : (input.role ?? 'standby');

  const doc: StudioPrinterDocument = {
    id,
    studioId,
    name: input.name,
    driverName: input.driverName || input.name,
    role,
    isColorSupported: isColor,
    supportedPaperSizes: Array.from(new Set(input.supportedPaperSizes ?? ['A4'])),
    duplexSupport,
    supportedDuplexSizes:
      duplexSupport === 'supported' ? Array.from(new Set(input.supportedDuplexSizes ?? [])) : [],
    capabilityProvenance: 'manual_verified',
    status: input.deviceId ? 'online' : 'offline',
    isDefaultOsPrinter: false,
    isEnabled: input.isEnabled ?? true,
    assignmentType: 'admin_assigned',
    configLock: {
      managedByAdmin: true,
      paperSizesLocked: true,
      capabilitiesLocked: true,
      updatedBy: actorId,
      updatedAt: now.toISOString(),
    },
    ...(input.deviceId ? { deviceId: input.deviceId } : {}),
    ...(input.printRates
      ? {
          printRates: sanitizePrinterRates(
            input.printRates,
            isColor,
            duplexSupport === 'supported'
          ),
        }
      : {}),
    lastSeenAt: now,
    createdAt: now,
    updatedAt: now,
  };

  await db.collection<StudioPrinterDocument>(PRINTERS_COLLECTION).insertOne(doc);
  return doc;
}

export async function updateAdminStudioPrinter(
  db: Db,
  studioId: string,
  printerId: string,
  patch: AdminUpdatePrinterRequest,
  actorId: string
): Promise<StudioPrinterDocument | null> {
  const existing = await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .findOne({ studioId, id: printerId });
  if (!existing) return null;

  const now = new Date();
  const effectiveColor = patch.isColorSupported ?? existing.isColorSupported;
  const effectiveDuplex = patch.duplexSupport ?? existing.duplexSupport;
  const updateData: Partial<StudioPrinterDocument> = { updatedAt: now };

  if (patch.name !== undefined) updateData.name = patch.name;
  if (patch.driverName !== undefined) updateData.driverName = patch.driverName;
  if (patch.isEnabled !== undefined) updateData.isEnabled = patch.isEnabled;
  if (patch.role !== undefined) {
    updateData.role = patch.role === 'active_color' && !effectiveColor ? 'active_bw' : patch.role;
  }
  if (patch.isColorSupported !== undefined) {
    updateData.isColorSupported = patch.isColorSupported;
    if (!patch.isColorSupported && (updateData.role ?? existing.role) === 'active_color') {
      updateData.role = 'active_bw';
    }
  }
  if (patch.duplexSupport !== undefined) {
    updateData.duplexSupport = patch.duplexSupport;
    updateData.capabilityProvenance = 'manual_verified';
    if (patch.duplexSupport !== 'supported') {
      updateData.supportedDuplexSizes = [];
    }
  }
  if (patch.supportedPaperSizes && patch.supportedPaperSizes.length > 0) {
    updateData.supportedPaperSizes = Array.from(new Set(patch.supportedPaperSizes));
  }
  if (patch.supportedDuplexSizes !== undefined && effectiveDuplex === 'supported') {
    updateData.supportedDuplexSizes = Array.from(new Set(patch.supportedDuplexSizes));
  }
  if (patch.printRates !== undefined) {
    updateData.printRates = sanitizePrinterRates(
      patch.printRates,
      effectiveColor,
      effectiveDuplex === 'supported'
    );
  }

  updateData.configLock = {
    managedByAdmin: true,
    paperSizesLocked:
      Boolean(patch.supportedPaperSizes?.length) || Boolean(existing.configLock?.paperSizesLocked),
    capabilitiesLocked:
      patch.isColorSupported !== undefined ||
      patch.duplexSupport !== undefined ||
      Boolean(existing.configLock?.capabilitiesLocked),
    updatedBy: actorId,
    updatedAt: now.toISOString(),
  };

  await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .updateOne({ studioId, id: printerId }, { $set: updateData });

  return db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .findOne({ studioId, id: printerId });
}

export async function updateStudioPrinterConfiguration(
  db: Db,
  studioId: string,
  printerId: string,
  config: {
    supportedPaperSizes?: PaperSize[];
    supportedDuplexSizes?: PaperSize[];
    printRates?: StudioPrintRatesContract;
    isEnabled?: boolean;
    role?: PrinterRole;
  }
): Promise<StudioPrinterDocument | null> {
  const printer = await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .findOne({ studioId, id: printerId });
  if (!printer) return null;

  const updateData: Partial<StudioPrinterDocument> = { updatedAt: new Date() };
  if (config.isEnabled !== undefined) {
    updateData.isEnabled = config.isEnabled;
  }
  if (config.role !== undefined) {
    updateData.role =
      config.role === 'active_color' && !printer.isColorSupported ? 'active_bw' : config.role;
  }
  if (config.supportedPaperSizes && config.supportedPaperSizes.length > 0) {
    updateData.supportedPaperSizes = config.supportedPaperSizes;
  }
  if (config.supportedDuplexSizes !== undefined) {
    updateData.supportedDuplexSizes = config.supportedDuplexSizes;
  }
  if (config.printRates !== undefined) {
    updateData.printRates = sanitizePrinterRates(
      config.printRates,
      printer.isColorSupported,
      printer.duplexSupport === 'supported'
    );
  }

  await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .updateOne({ studioId, id: printerId }, { $set: updateData });

  return db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .findOne({ studioId, id: printerId });
}
