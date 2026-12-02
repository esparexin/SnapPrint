import crypto from 'node:crypto';
import { Db } from 'mongodb';
import { CreateCustomPaperSizeRequest, CustomPaperSize } from '@snapprint/contracts';
import { PRINTERS_COLLECTION, StudioPrinterDocument } from './printer.repository.js';

export const CUSTOM_PAPER_SIZES_COLLECTION = 'studio_paper_sizes';

export interface CustomPaperSizeDocument {
  id: string;
  studioId: string;
  printerId: string;
  name: string;
  width: number;
  height: number;
  unit: 'mm' | 'cm' | 'in';
  isEnabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export async function listCustomPaperSizes(
  db: Db,
  studioId: string,
  printerId?: string
): Promise<CustomPaperSize[]> {
  const query: Record<string, unknown> = { studioId };
  if (printerId) query.printerId = printerId;

  const docs = await db
    .collection<CustomPaperSizeDocument>(CUSTOM_PAPER_SIZES_COLLECTION)
    .find(query, { projection: { _id: 0 } })
    .sort({ createdAt: 1 })
    .toArray();

  return docs.map((d) => ({
    id: d.id,
    studioId: d.studioId,
    printerId: d.printerId,
    name: d.name,
    width: d.width,
    height: d.height,
    unit: d.unit,
    isEnabled: d.isEnabled,
    createdAt: d.createdAt.toISOString(),
    updatedAt: d.updatedAt.toISOString(),
  }));
}

export async function createCustomPaperSize(
  db: Db,
  studioId: string,
  input: CreateCustomPaperSizeRequest
): Promise<CustomPaperSize> {
  const now = new Date();
  const id = `cps_${crypto.randomBytes(6).toString('hex')}`;
  const doc: CustomPaperSizeDocument = {
    id,
    studioId,
    printerId: input.printerId,
    name: input.name,
    width: input.width,
    height: input.height,
    unit: input.unit,
    isEnabled: input.isEnabled ?? true,
    createdAt: now,
    updatedAt: now,
  };

  await db.collection<CustomPaperSizeDocument>(CUSTOM_PAPER_SIZES_COLLECTION).insertOne(doc);

  // Link custom paper size directly into the physical printer's supportedPaperSizes array
  const printer = await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .findOne({ studioId, id: input.printerId }, { projection: { _id: 0, supportedPaperSizes: 1 } });
  if (printer) {
    const currentSizes = printer.supportedPaperSizes || [];
    if (!currentSizes.includes(id)) {
      await db
        .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
        .updateOne(
          { studioId, id: input.printerId },
          { $set: { supportedPaperSizes: [...currentSizes, id] } }
        );
    }
  }

  return {
    id: doc.id,
    studioId: doc.studioId,
    printerId: doc.printerId,
    name: doc.name,
    width: doc.width,
    height: doc.height,
    unit: doc.unit,
    isEnabled: doc.isEnabled,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export async function deleteCustomPaperSize(
  db: Db,
  studioId: string,
  id: string
): Promise<boolean> {
  const existing = await db
    .collection<CustomPaperSizeDocument>(CUSTOM_PAPER_SIZES_COLLECTION)
    .findOne({ studioId, id }, { projection: { _id: 0 } });
  if (!existing) return false;

  const printer = await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .findOne({ studioId, id: existing.printerId }, { projection: { _id: 0 } });
  if (printer) {
    const nextSizes = (printer.supportedPaperSizes || []).filter((s) => s !== id);
    const nextDuplexSizes = (printer.supportedDuplexSizes || []).filter((s) => s !== id);
    const nextRates = printer.printRates ? { ...printer.printRates } : undefined;
    if (nextRates && id in nextRates) {
      delete nextRates[id];
    }
    await db.collection<StudioPrinterDocument>(PRINTERS_COLLECTION).updateOne(
      { studioId, id: existing.printerId },
      {
        $set: {
          supportedPaperSizes: nextSizes,
          supportedDuplexSizes: nextDuplexSizes,
          ...(nextRates ? { printRates: nextRates } : {}),
          updatedAt: new Date(),
        },
      }
    );
  }

  const res = await db
    .collection<CustomPaperSizeDocument>(CUSTOM_PAPER_SIZES_COLLECTION)
    .deleteOne({ studioId, id });
  return res.deletedCount > 0;
}

export async function toggleCustomPaperSize(
  db: Db,
  studioId: string,
  id: string,
  isEnabled: boolean
): Promise<boolean> {
  const existing = await db
    .collection<CustomPaperSizeDocument>(CUSTOM_PAPER_SIZES_COLLECTION)
    .findOne({ studioId, id }, { projection: { _id: 0 } });
  if (!existing) return false;

  const now = new Date();
  await db
    .collection<CustomPaperSizeDocument>(CUSTOM_PAPER_SIZES_COLLECTION)
    .updateOne({ studioId, id }, { $set: { isEnabled, updatedAt: now } });

  const printer = await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .findOne({ studioId, id: existing.printerId }, { projection: { _id: 0 } });
  if (printer) {
    const current = printer.supportedPaperSizes || [];
    const nextSizes = isEnabled
      ? current.includes(id)
        ? current
        : [...current, id]
      : current.filter((s) => s !== id);
    const nextDuplex = isEnabled
      ? printer.supportedDuplexSizes || []
      : (printer.supportedDuplexSizes || []).filter((s) => s !== id);
    await db.collection<StudioPrinterDocument>(PRINTERS_COLLECTION).updateOne(
      { studioId, id: existing.printerId },
      {
        $set: {
          supportedPaperSizes: nextSizes,
          supportedDuplexSizes: nextDuplex,
          updatedAt: now,
        },
      }
    );
  }

  return true;
}

export async function updateCustomPaperSize(
  db: Db,
  studioId: string,
  id: string,
  updates: {
    name?: string;
    width?: number;
    height?: number;
    unit?: 'mm' | 'cm' | 'in';
    isEnabled?: boolean;
  }
): Promise<CustomPaperSize | null> {
  const existing = await db
    .collection<CustomPaperSizeDocument>(CUSTOM_PAPER_SIZES_COLLECTION)
    .findOne({ studioId, id }, { projection: { _id: 0 } });
  if (!existing) return null;

  const now = new Date();
  const patch: Partial<CustomPaperSizeDocument> = { updatedAt: now };
  if (updates.name !== undefined) patch.name = updates.name;
  if (updates.width !== undefined) patch.width = updates.width;
  if (updates.height !== undefined) patch.height = updates.height;
  if (updates.unit !== undefined) patch.unit = updates.unit;
  if (updates.isEnabled !== undefined) patch.isEnabled = updates.isEnabled;

  await db
    .collection<CustomPaperSizeDocument>(CUSTOM_PAPER_SIZES_COLLECTION)
    .updateOne({ studioId, id }, { $set: patch });

  if (updates.isEnabled !== undefined) {
    await toggleCustomPaperSize(db, studioId, id, updates.isEnabled);
  }

  const updated = await db
    .collection<CustomPaperSizeDocument>(CUSTOM_PAPER_SIZES_COLLECTION)
    .findOne({ studioId, id }, { projection: { _id: 0 } });
  if (!updated) return null;

  return {
    id: updated.id,
    studioId: updated.studioId,
    printerId: updated.printerId,
    name: updated.name,
    width: updated.width,
    height: updated.height,
    unit: updated.unit,
    isEnabled: updated.isEnabled,
    createdAt: updated.createdAt.toISOString(),
    updatedAt: updated.updatedAt.toISOString(),
  };
}
