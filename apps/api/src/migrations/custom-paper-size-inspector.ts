import { Db } from 'mongodb';
import {
  buildCustomPaperSizeNormalizedKey,
  CUSTOM_PAPER_SIZES_COLLECTION,
  CustomPaperSizeDocument,
} from '../repositories/custom-paper-size.repository.js';
import { ORDERS_COLLECTION } from '../repositories/order.repository.js';
import { PRINT_JOBS_COLLECTION } from '../repositories/print-job.repository.js';
import { PRINTERS_COLLECTION } from '../repositories/printer.repository.js';
import { STUDIOS_COLLECTION } from '../repositories/studio.repository.js';

export const TARGET_CPS_INDEX_NAME = 'uid_studio_paper_size_printer_spec';

export interface CustomPaperSizeDuplicateGroup {
  studioId: string;
  printerId: string;
  normalizedKey: string;
  ids: string[];
  referencedIn: {
    printers: number;
    studios: number;
    orders: number;
    printJobs: number;
  };
}

export interface CustomPaperSizeInspectionState {
  totalCustomSizes: number;
  nullOrMissingFields: number;
  backfillTargets: Array<{ studioId: string; id: string; expectedKey: string }>;
  duplicateGroups: CustomPaperSizeDuplicateGroup[];
  hasUniqueIndex: boolean;
  blockers: string[];
}

function isValidCustomSizeDoc(
  doc: Partial<CustomPaperSizeDocument>
): doc is CustomPaperSizeDocument {
  return (
    typeof doc.id === 'string' &&
    doc.id.length > 0 &&
    typeof doc.studioId === 'string' &&
    doc.studioId.length > 0 &&
    typeof doc.printerId === 'string' &&
    doc.printerId.length > 0 &&
    typeof doc.name === 'string' &&
    doc.name.trim().length > 0 &&
    typeof doc.width === 'number' &&
    Number.isFinite(doc.width) &&
    doc.width > 0 &&
    typeof doc.height === 'number' &&
    Number.isFinite(doc.height) &&
    doc.height > 0 &&
    (doc.unit === 'mm' || doc.unit === 'cm' || doc.unit === 'in')
  );
}

export async function inspectCustomPaperSizeState(db: Db): Promise<CustomPaperSizeInspectionState> {
  const col = db.collection<CustomPaperSizeDocument>(CUSTOM_PAPER_SIZES_COLLECTION);
  const docs = await col.find({}, { projection: { _id: 0 } }).toArray();
  const blockers: string[] = [];

  let nullOrMissingFields = 0;
  const backfillTargets: Array<{ studioId: string; id: string; expectedKey: string }> = [];
  const byGroup = new Map<string, CustomPaperSizeDocument[]>();

  for (const doc of docs) {
    if (!isValidCustomSizeDoc(doc)) {
      nullOrMissingFields += 1;
      continue;
    }
    const expectedKey = buildCustomPaperSizeNormalizedKey(doc);
    if (doc.normalizedKey !== expectedKey) {
      backfillTargets.push({ studioId: doc.studioId, id: doc.id, expectedKey });
    }
    const groupKey = `${doc.studioId}\0${doc.printerId}\0${expectedKey}`;
    const bucket = byGroup.get(groupKey);
    if (bucket) bucket.push(doc);
    else byGroup.set(groupKey, [doc]);
  }

  if (nullOrMissingFields > 0) {
    blockers.push(
      `Found ${nullOrMissingFields} studio_paper_sizes document(s) missing required identity fields.`
    );
  }

  const duplicateGroups: CustomPaperSizeDuplicateGroup[] = [];
  for (const [, groupDocs] of byGroup) {
    if (groupDocs.length <= 1) continue;
    const { studioId, printerId } = groupDocs[0]!;
    const normalizedKey = buildCustomPaperSizeNormalizedKey(groupDocs[0]!);
    const ids = groupDocs.map((d) => d.id);
    const idSet = new Set(ids);

    const [printers, studioDoc, ordersCount, printJobsCount] = await Promise.all([
      db
        .collection<{
          supportedPaperSizes?: string[];
          supportedDuplexSizes?: string[];
          printRates?: Record<string, unknown>;
        }>(PRINTERS_COLLECTION)
        .find(
          { studioId },
          { projection: { _id: 0, supportedPaperSizes: 1, supportedDuplexSizes: 1, printRates: 1 } }
        )
        .toArray(),
      db
        .collection<{
          capabilities?: { supportedPaperSizes?: string[] };
          printRates?: Record<string, unknown>;
        }>(STUDIOS_COLLECTION)
        .findOne(
          { id: studioId },
          { projection: { _id: 0, 'capabilities.supportedPaperSizes': 1, printRates: 1 } }
        ),
      db
        .collection(ORDERS_COLLECTION)
        .countDocuments({ studioId, 'items.paperSize': { $in: ids } }),
      db.collection(PRINT_JOBS_COLLECTION).countDocuments({ studioId, paperSize: { $in: ids } }),
    ]);

    const printerRefs = printers.filter(
      (p) =>
        p.supportedPaperSizes?.some((s) => idSet.has(s)) ||
        p.supportedDuplexSizes?.some((s) => idSet.has(s)) ||
        Object.keys(p.printRates ?? {}).some((k) => idSet.has(k))
    ).length;
    const studioRefs =
      studioDoc &&
      (studioDoc.capabilities?.supportedPaperSizes?.some((s) => idSet.has(s)) ||
        Object.keys(studioDoc.printRates ?? {}).some((k) => idSet.has(k)))
        ? 1
        : 0;

    duplicateGroups.push({
      studioId,
      printerId,
      normalizedKey,
      ids,
      referencedIn: {
        printers: printerRefs,
        studios: studioRefs,
        orders: ordersCount,
        printJobs: printJobsCount,
      },
    });
  }

  if (duplicateGroups.length > 0) {
    blockers.push(
      `Found ${duplicateGroups.length} duplicate custom paper-size group(s) requiring explicit owner reconciliation approval before deleting/merging records.`
    );
  }

  const existingCollections = await db
    .listCollections({ name: CUSTOM_PAPER_SIZES_COLLECTION })
    .toArray();
  const indexes = existingCollections.length > 0 ? await col.listIndexes().toArray() : [];
  const hasUniqueIndex = indexes.some(
    (idx) => idx.name === TARGET_CPS_INDEX_NAME && Boolean(idx.unique)
  );

  return {
    totalCustomSizes: docs.length,
    nullOrMissingFields,
    backfillTargets,
    duplicateGroups,
    hasUniqueIndex,
    blockers,
  };
}
