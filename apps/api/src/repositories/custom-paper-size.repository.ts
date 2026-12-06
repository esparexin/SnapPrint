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
  normalizedKey?: string;
  isEnabled: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export function buildCustomPaperSizeNormalizedKey(input: {
  name: string;
  width: number;
  height: number;
  unit: 'mm' | 'cm' | 'in';
}): string {
  return `${input.name.trim().toLowerCase()}|${Number(input.width)}|${Number(input.height)}|${input.unit}`;
}

function isDuplicateKeyError(err: unknown): boolean {
  return Boolean(
    err && typeof err === 'object' && 'code' in err && (err as { code?: unknown }).code === 11000
  );
}

function toCustomPaperSizeDto(d: CustomPaperSizeDocument): CustomPaperSize {
  return {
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
  };
}

export async function findCustomPaperSizeById(
  db: Db,
  studioId: string,
  id: string
): Promise<CustomPaperSizeDocument | null> {
  return db
    .collection<CustomPaperSizeDocument>(CUSTOM_PAPER_SIZES_COLLECTION)
    .findOne({ studioId, id }, { projection: { _id: 0 } });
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

  return docs.map(toCustomPaperSizeDto);
}

export async function createCustomPaperSize(
  db: Db,
  studioId: string,
  input: CreateCustomPaperSizeRequest
): Promise<CustomPaperSize> {
  const now = new Date();
  const normalizedKey = buildCustomPaperSizeNormalizedKey(input);
  const candidate: CustomPaperSizeDocument = {
    id: `cps_${crypto.randomBytes(6).toString('hex')}`,
    studioId,
    printerId: input.printerId,
    name: input.name.trim(),
    width: input.width,
    height: input.height,
    unit: input.unit,
    normalizedKey,
    isEnabled: input.isEnabled ?? true,
    createdAt: now,
    updatedAt: now,
  };

  const col = db.collection<CustomPaperSizeDocument>(CUSTOM_PAPER_SIZES_COLLECTION);
  let doc: CustomPaperSizeDocument | null = null;
  try {
    doc = await col.findOneAndUpdate(
      { studioId, printerId: input.printerId, normalizedKey },
      { $setOnInsert: candidate },
      { upsert: true, returnDocument: 'after', projection: { _id: 0 } }
    );
  } catch (err) {
    if (!isDuplicateKeyError(err)) throw err;
    doc = await col.findOne(
      { studioId, printerId: input.printerId, normalizedKey },
      { projection: { _id: 0 } }
    );
  }
  const persisted = doc ?? candidate;

  // Atomically link custom paper size into supportedPaperSizes without racing concurrent additions
  await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .updateOne(
      { studioId, id: input.printerId },
      { $addToSet: { supportedPaperSizes: persisted.id }, $set: { updatedAt: now } }
    );

  return toCustomPaperSizeDto(persisted);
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

  const printerUpdate = isEnabled
    ? { $addToSet: { supportedPaperSizes: id }, $set: { updatedAt: now } }
    : { $pull: { supportedPaperSizes: id, supportedDuplexSizes: id }, $set: { updatedAt: now } };
  await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .updateOne({ studioId, id: existing.printerId }, printerUpdate);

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
  if (updates.name !== undefined) patch.name = updates.name.trim();
  if (updates.width !== undefined) patch.width = updates.width;
  if (updates.height !== undefined) patch.height = updates.height;
  if (updates.unit !== undefined) patch.unit = updates.unit;
  if (updates.isEnabled !== undefined) patch.isEnabled = updates.isEnabled;
  patch.normalizedKey = buildCustomPaperSizeNormalizedKey({
    name: patch.name ?? existing.name,
    width: patch.width ?? existing.width,
    height: patch.height ?? existing.height,
    unit: patch.unit ?? existing.unit,
  });

  try {
    await db
      .collection<CustomPaperSizeDocument>(CUSTOM_PAPER_SIZES_COLLECTION)
      .updateOne({ studioId, id }, { $set: patch });
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      throw Object.assign(
        new Error('A custom paper size with these specifications already exists on this printer.'),
        { statusCode: 409, code: 'DUPLICATE_PAPER_SIZE' }
      );
    }
    throw err;
  }

  if (updates.isEnabled !== undefined) {
    await toggleCustomPaperSize(db, studioId, id, updates.isEnabled);
  }

  const updated = await db
    .collection<CustomPaperSizeDocument>(CUSTOM_PAPER_SIZES_COLLECTION)
    .findOne({ studioId, id }, { projection: { _id: 0 } });
  return updated ? toCustomPaperSizeDto(updated) : null;
}
