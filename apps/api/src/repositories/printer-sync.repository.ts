import { Db } from 'mongodb';
import { AgentSyncMode, DiscoveredPrinter } from '@snapprint/contracts';
import { normalizePrinterRole } from '@snapprint/domain';
import {
  buildSyncedPrinterFields,
  deleteStudioPrinter,
  normalizePrinterDocument,
  PRINTERS_COLLECTION,
  StudioPrinterDocument,
} from './printer.repository.js';
import {
  hasMeaningfulPrinterChange,
  MISSING_OS_PRINTER_TELEMETRY,
  samePrinterTelemetry,
  selectEligibleDiscoveredPrinters,
} from './printer-sync-diff.js';
import { dispatchWaitingPaidOrders } from './print-job-queue.repository.js';

async function upsertStudioPrinter(
  db: Db,
  studioId: string,
  p: DiscoveredPrinter,
  deviceId: string | undefined,
  now: Date
): Promise<{ printer: StudioPrinterDocument; changed: boolean }> {
  const existing = await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .findOne({ studioId, id: p.printerId }, { projection: { _id: 0 } });
  const pFields = buildSyncedPrinterFields(p, existing, deviceId, now);

  if (existing) {
    const before = normalizePrinterDocument(structuredClone(existing));
    pFields.role = normalizePrinterRole(before.role);
    await db
      .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
      .updateOne({ studioId, id: p.printerId }, { $set: pFields });
    const next = normalizePrinterDocument({ ...before, ...pFields } as StudioPrinterDocument);
    return {
      printer: next,
      changed: hasMeaningfulPrinterChange(before, next),
    };
  }

  const inserted: StudioPrinterDocument = {
    id: p.printerId,
    studioId,
    role: 'backup',
    assignmentType: 'agent_discovered',
    ...(pFields as Omit<StudioPrinterDocument, 'id' | 'studioId' | 'role' | 'createdAt'>),
    createdAt: now,
  } as StudioPrinterDocument;
  await db.collection<StudioPrinterDocument>(PRINTERS_COLLECTION).insertOne(inserted);
  return { printer: normalizePrinterDocument(inserted), changed: true };
}

async function ensureStudioHasActivePrinter(
  db: Db,
  studioId: string,
  candidates: DiscoveredPrinter[],
  now: Date
): Promise<boolean> {
  const activeCount = await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .countDocuments({
      studioId,
      isEnabled: { $ne: false },
      role: { $in: ['primary', 'active_bw', 'active_color'] },
    });
  if (activeCount === 0 && candidates.length > 0) {
    const enabledDocs = await db
      .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
      .find({ studioId, isEnabled: { $ne: false } }, { projection: { _id: 0, id: 1 } })
      .toArray();
    const enabledIds = new Set(enabledDocs.map((d) => d.id));
    const eligible = candidates.filter((p) => enabledIds.has(p.printerId));
    const target = eligible.find((p) => p.isDefaultOsPrinter) || eligible[0];
    if (target) {
      const res = await db
        .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
        .updateOne(
          { studioId, id: target.printerId },
          { $set: { role: 'primary', updatedAt: now } }
        );
      return res.modifiedCount > 0;
    }
  }
  return false;
}

export async function registerSelectedPrinters(
  db: Db,
  studioId: string,
  printers: DiscoveredPrinter[],
  deviceId: string
): Promise<StudioPrinterDocument[]> {
  const now = new Date();
  const saved: StudioPrinterDocument[] = [];
  for (const p of printers) {
    const { printer } = await upsertStudioPrinter(
      db,
      studioId,
      { ...p, isOsInstalled: true },
      deviceId,
      now
    );
    saved.push(printer);
  }
  await ensureStudioHasActivePrinter(db, studioId, printers, now);
  return saved.map(normalizePrinterDocument);
}

export async function unregisterAgentPrinter(
  db: Db,
  studioId: string,
  deviceId: string,
  printerId: string
): Promise<{ ok: true } | { ok: false; reason: 'NOT_FOUND' | 'DEVICE_MISMATCH' }> {
  const printer = await db
    .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
    .findOne({ studioId, id: printerId }, { projection: { _id: 0 } });
  if (!printer) return { ok: false, reason: 'NOT_FOUND' };
  if (printer.deviceId && printer.deviceId !== deviceId) {
    return { ok: false, reason: 'DEVICE_MISMATCH' };
  }
  const deleted = await deleteStudioPrinter(db, studioId, printerId);
  return deleted ? { ok: true } : { ok: false, reason: 'NOT_FOUND' };
}

export interface SyncDiscoveredPrintersResult {
  syncedCount: number;
  hasMeaningfulChanges: boolean;
}

export async function syncDiscoveredPrintersWithChanges(
  db: Db,
  studioId: string,
  printers: DiscoveredPrinter[],
  deviceId?: string,
  syncMode: AgentSyncMode = 'full'
): Promise<SyncDiscoveredPrintersResult> {
  const now = new Date();
  if (syncMode === 'status_only' && deviceId) {
    const registered = await db
      .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
      .find({ studioId, deviceId }, { projection: { _id: 0 } })
      .toArray();
    const byId = new Map(printers.map((p) => [p.printerId, p]));
    let [syncedCount, recoveredOnline, hasOnlinePrinter, hasMeaningfulChanges] = [
      0,
      false,
      false,
      false,
    ];
    for (const reg of registered) {
      const match = byId.get(reg.id);
      if (match) {
        const wasUnavailable = reg.status !== 'online' || reg.isOsInstalled === false;
        const { changed } = await upsertStudioPrinter(
          db,
          studioId,
          { ...match, isOsInstalled: true },
          deviceId,
          now
        );
        if (changed) hasMeaningfulChanges = true;
        if (wasUnavailable && match.status === 'online') recoveredOnline = true;
        if (match.status === 'online') hasOnlinePrinter = true;
        syncedCount += 1;
      } else {
        if (
          reg.status !== 'offline' ||
          reg.isOsInstalled !== false ||
          !samePrinterTelemetry(reg.telemetry, MISSING_OS_PRINTER_TELEMETRY)
        ) {
          hasMeaningfulChanges = true;
        }
        await db.collection<StudioPrinterDocument>(PRINTERS_COLLECTION).updateOne(
          { studioId, id: reg.id },
          {
            $set: {
              status: 'offline',
              isOsInstalled: false,
              telemetry: MISSING_OS_PRINTER_TELEMETRY,
              updatedAt: now,
            },
          }
        );
      }
    }
    if (recoveredOnline || hasOnlinePrinter) {
      await dispatchWaitingPaidOrders(db, studioId, { immediate: recoveredOnline }).catch(() => 0);
    }
    return { syncedCount, hasMeaningfulChanges };
  }

  const { eligiblePrinters, deleteRegex } = selectEligibleDiscoveredPrinters(printers);

  const spamDeleted = await db.collection<StudioPrinterDocument>(PRINTERS_COLLECTION).deleteMany({
    studioId,
    $or: [{ name: { $regex: deleteRegex } }, { driverName: { $regex: deleteRegex } }],
  });
  let hasMeaningfulChanges = (spamDeleted.deletedCount ?? 0) > 0;

  const eligiblePrinterIds = eligiblePrinters.map((p) => p.printerId);
  if (deviceId) {
    const pruned = await db.collection<StudioPrinterDocument>(PRINTERS_COLLECTION).deleteMany({
      studioId,
      deviceId,
      assignmentType: { $ne: 'admin_assigned' },
      id: { $nin: eligiblePrinterIds },
    });
    if ((pruned.deletedCount ?? 0) > 0) hasMeaningfulChanges = true;
  }

  for (const p of eligiblePrinters) {
    const { changed } = await upsertStudioPrinter(
      db,
      studioId,
      { ...p, isOsInstalled: true },
      deviceId,
      now
    );
    if (changed) hasMeaningfulChanges = true;
  }
  if (await ensureStudioHasActivePrinter(db, studioId, eligiblePrinters, now)) {
    hasMeaningfulChanges = true;
  }
  if (eligiblePrinters.some((p) => p.status === 'online')) {
    await dispatchWaitingPaidOrders(db, studioId).catch(() => 0);
  }
  return { syncedCount: printers.length, hasMeaningfulChanges };
}

export async function syncDiscoveredPrinters(
  db: Db,
  studioId: string,
  printers: DiscoveredPrinter[],
  deviceId?: string,
  syncMode: AgentSyncMode = 'full'
): Promise<number> {
  const { syncedCount } = await syncDiscoveredPrintersWithChanges(
    db,
    studioId,
    printers,
    deviceId,
    syncMode
  );
  return syncedCount;
}
