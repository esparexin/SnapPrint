import { Db } from 'mongodb';
import {
  AdminUpdatePrinterRequest,
  FirstPrintClearTarget,
  PaperSize,
  PrinterPrintMode,
  PrinterRole,
  StudioPrintRatesContract,
  StudioPrintRatesSchema,
} from '@snapprint/contracts';
import {
  mergeAndValidatePrintRatesPatch,
  normalizePrinterRole,
  resolveEffectivePrintMode,
  sanitizePrinterRates,
} from '@snapprint/domain';
import { PrintRatesValidationError } from './studio-payment-sync.js';
import {
  normalizePrinterDocument,
  PRINTERS_COLLECTION,
  StudioPrinterDocument,
} from './printer.repository.js';

export { sanitizePrinterRates };

export async function updateAdminStudioPrinter(
  db: Db,
  studioId: string,
  printerId: string,
  patch: AdminUpdatePrinterRequest
): Promise<StudioPrinterDocument | null> {
  const existing = await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .findOne({ studioId, id: printerId });
  if (!existing) return null;

  const now = new Date();
  const effectiveColor = patch.isColorSupported ?? existing.isColorSupported;
  const effectiveDuplex = patch.duplexSupport ?? existing.duplexSupport;
  const effectivePrintMode = resolveEffectivePrintMode({
    isColorSupported: effectiveColor,
    printMode: patch.printMode ?? existing.printMode,
  });

  const updateData: Partial<StudioPrinterDocument> = {
    updatedAt: now,
    printMode: effectivePrintMode,
  };

  if (patch.name !== undefined) updateData.name = patch.name;
  if (patch.driverName !== undefined) updateData.driverName = patch.driverName;
  if (patch.isEnabled !== undefined) updateData.isEnabled = patch.isEnabled;
  if (patch.role !== undefined) {
    updateData.role = normalizePrinterRole(patch.role);
  }
  if (patch.isColorSupported !== undefined) {
    updateData.isColorSupported = patch.isColorSupported;
    updateData.capabilityProvenance = 'manual_verified';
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
    const effectiveSizes = updateData.supportedPaperSizes ?? existing.supportedPaperSizes ?? ['A4'];
    updateData.supportedDuplexSizes = Array.from(new Set(patch.supportedDuplexSizes)).filter((s) =>
      effectiveSizes.includes(s)
    );
  }
  if (patch.printRates !== undefined) {
    const merged = mergeAndValidatePrintRatesPatch({
      existingRates: existing.printRates,
      incomingRates: patch.printRates,
    });
    if (!merged.ok) throw new PrintRatesValidationError(merged.message, merged.issues);
    const sanitized = sanitizePrinterRates(
      merged.rates,
      effectiveColor,
      effectiveDuplex === 'supported',
      effectivePrintMode
    );
    const parsed = StudioPrintRatesSchema.safeParse(sanitized);
    if (!parsed.success) {
      throw new PrintRatesValidationError(
        parsed.error.issues[0]?.message || 'Invalid print rates.',
        parsed.error.issues
      );
    }
    updateData.printRates = parsed.data;
  }

  await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .updateOne({ studioId, id: printerId }, { $set: updateData });

  const updated = await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .findOne({ studioId, id: printerId });
  return updated ? normalizePrinterDocument(updated) : null;
}

export async function updateStudioPrinterConfiguration(
  db: Db,
  studioId: string,
  printerId: string,
  config: {
    supportedPaperSizes?: PaperSize[];
    supportedDuplexSizes?: PaperSize[];
    printRates?: StudioPrintRatesContract;
    clearFirstPrintPrices?: FirstPrintClearTarget[];
    isEnabled?: boolean;
    printMode?: PrinterPrintMode;
    role?: PrinterRole;
  }
): Promise<StudioPrinterDocument | null> {
  const printer = await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .findOne({ studioId, id: printerId });
  if (!printer) return null;

  const nextPrintMode = resolveEffectivePrintMode({
    isColorSupported: printer.isColorSupported,
    printMode: config.printMode ?? printer.printMode,
  });

  const updateData: Partial<StudioPrinterDocument> = {
    updatedAt: new Date(),
    printMode: nextPrintMode,
  };
  if (config.isEnabled !== undefined) {
    updateData.isEnabled = config.isEnabled;
  }
  if (config.role !== undefined) {
    updateData.role = normalizePrinterRole(config.role);
  }
  if (config.supportedPaperSizes && config.supportedPaperSizes.length > 0) {
    updateData.supportedPaperSizes = Array.from(new Set(config.supportedPaperSizes));
  }
  const effectiveSizes = updateData.supportedPaperSizes ?? printer.supportedPaperSizes ?? ['A4'];
  if (config.supportedDuplexSizes !== undefined) {
    updateData.supportedDuplexSizes =
      printer.duplexSupport === 'supported'
        ? Array.from(new Set(config.supportedDuplexSizes)).filter((s) => effectiveSizes.includes(s))
        : [];
  } else if (updateData.supportedPaperSizes && printer.supportedDuplexSizes?.length) {
    updateData.supportedDuplexSizes = printer.supportedDuplexSizes.filter((s) =>
      effectiveSizes.includes(s)
    );
  }
  if (config.printRates !== undefined || (config.clearFirstPrintPrices?.length ?? 0) > 0) {
    const merged = mergeAndValidatePrintRatesPatch({
      existingRates: printer.printRates,
      incomingRates: config.printRates,
      clearFirstPrintPrices: config.clearFirstPrintPrices,
    });
    if (!merged.ok) throw new PrintRatesValidationError(merged.message, merged.issues);
    if (merged.rates !== undefined) {
      const sanitized = sanitizePrinterRates(
        merged.rates,
        printer.isColorSupported,
        printer.duplexSupport === 'supported',
        nextPrintMode
      );
      const parsed = StudioPrintRatesSchema.safeParse(sanitized);
      if (!parsed.success) {
        throw new PrintRatesValidationError(
          parsed.error.issues[0]?.message || 'Invalid print rates.',
          parsed.error.issues
        );
      }
      updateData.printRates = parsed.data;
    }
  }

  await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .updateOne({ studioId, id: printerId }, { $set: updateData });

  const updated = await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .findOne({ studioId, id: printerId });
  return updated ? normalizePrinterDocument(updated) : null;
}
