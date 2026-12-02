import { Db } from 'mongodb';
import { AgentSyncMode, DiscoveredPrinter } from '@snapprint/contracts';
import { normalizePrinterRole, resolveEffectivePrintMode } from '@snapprint/domain';
import {
    deleteStudioPrinter,
    normalizePrinterDocument,
    PRINTERS_COLLECTION,
    StudioPrinterDocument,
} from './printer.repository.js';

async function upsertStudioPrinter(
    db: Db,
    studioId: string,
    p: DiscoveredPrinter,
    deviceId: string | undefined,
    now: Date
): Promise<StudioPrinterDocument> {
    const existing = await db
        .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
        .findOne({ studioId, id: p.printerId }, { projection: { _id: 0 } });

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

    const effectiveColorSupport = isManualVerified ? existing!.isColorSupported : p.isColorSupported;
    const preservedPrintMode = existing
        ? resolveEffectivePrintMode({
            isColorSupported: effectiveColorSupport,
            printMode: existing.printMode,
        })
        : effectiveColorSupport
            ? 'both'
            : 'bw_only';

    const pFields: Partial<StudioPrinterDocument> = {
        name: p.name,
        driverName: p.driverName,
        ...(p.manufacturer ? { manufacturer: p.manufacturer } : {}),
        ...(p.model ? { model: p.model } : {}),
        ...(p.portName ? { portName: p.portName } : {}),
        isColorSupported: effectiveColorSupport,
        printMode: preservedPrintMode,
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
        isOsInstalled: p.isOsInstalled ?? true,
        isEnabled: existing?.isEnabled ?? true,
        telemetry: p.telemetry,
        deviceId: p.deviceId || deviceId || existing?.deviceId,
        lastSeenAt: now,
        updatedAt: now,
    };

    if (existing) {
        pFields.role = normalizePrinterRole(existing.role);
        await db
            .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
            .updateOne({ studioId, id: p.printerId }, { $set: pFields });
        return normalizePrinterDocument({ ...existing, ...pFields } as StudioPrinterDocument);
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
    return normalizePrinterDocument(inserted);
}

async function ensureStudioHasActivePrinter(
    db: Db,
    studioId: string,
    candidates: DiscoveredPrinter[],
    now: Date
): Promise<void> {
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
            await db
                .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
                .updateOne(
                    { studioId, id: target.printerId },
                    { $set: { role: 'primary', updatedAt: now } }
                );
        }
    }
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
        saved.push(
            await upsertStudioPrinter(db, studioId, { ...p, isOsInstalled: true }, deviceId, now)
        );
    }
    await ensureStudioHasActivePrinter(db, studioId, printers, now);
    return saved.map(normalizePrinterDocument);
}

export async function unregisterAgentPrinter(
    db: Db,
    studioId: string,
    deviceId: string,
    printerId: string
): Promise<{ ok: true } | { ok: false; reason: 'NOT_FOUND' | 'LOCKED' | 'DEVICE_MISMATCH' }> {
    const printer = await db
        .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
        .findOne({ studioId, id: printerId }, { projection: { _id: 0 } });
    if (!printer) return { ok: false, reason: 'NOT_FOUND' };
    if (printer.configLock?.managedByAdmin) return { ok: false, reason: 'LOCKED' };
    if (printer.deviceId && printer.deviceId !== deviceId) {
        return { ok: false, reason: 'DEVICE_MISMATCH' };
    }
    const deleted = await deleteStudioPrinter(db, studioId, printerId);
    return deleted ? { ok: true } : { ok: false, reason: 'NOT_FOUND' };
}

export async function syncDiscoveredPrinters(
    db: Db,
    studioId: string,
    printers: DiscoveredPrinter[],
    deviceId?: string,
    syncMode: AgentSyncMode = 'full'
): Promise<number> {
    const now = new Date();
    if (syncMode === 'status_only' && deviceId) {
        const registered = await db
            .collection<StudioPrinterDocument>(PRINTERS_COLLECTION)
            .find({ studioId, deviceId }, { projection: { _id: 0 } })
            .toArray();
        const byId = new Map(printers.map((p) => [p.printerId, p]));
        let syncedCount = 0;
        for (const reg of registered) {
            const match = byId.get(reg.id);
            if (match) {
                await upsertStudioPrinter(db, studioId, { ...match, isOsInstalled: true }, deviceId, now);
                syncedCount += 1;
            } else {
                await db.collection<StudioPrinterDocument>(PRINTERS_COLLECTION).updateOne(
                    { studioId, id: reg.id },
                    {
                        $set: {
                            status: 'offline',
                            isOsInstalled: false,
                            telemetry: {
                                hardwareAlert: 'spooler_stopped',
                                displayMessage: 'Printer removed or unavailable in operating system',
                                pendingQueueCount: 0,
                                isUsbConnected: false,
                            },
                            updatedAt: now,
                        },
                    }
                );
            }
        }
        return syncedCount;
    }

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
        await upsertStudioPrinter(db, studioId, { ...p, isOsInstalled: true }, deviceId, now);
    }
    await ensureStudioHasActivePrinter(db, studioId, eligiblePrinters, now);
    return printers.length;
}
