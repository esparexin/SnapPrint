import { ClientSession, Db } from 'mongodb';
import { runWithOptionalTransaction } from './migration-lock.js';
import {
  MigrationExecutionContext,
  MigrationPlanResult,
  SchemaMigration,
} from './migration-runner.js';

export const REMOVE_ADMIN_PRINTER_LOCKS_MIGRATION_ID = '20261208_003_remove_admin_printer_locks';
export const ADMIN_LOCK_ARCHIVE_COLLECTION = '_admin_lock_removal_archive';

interface LockInspectionSummary {
  studiosWithAdminManagedConfig: number;
  printersWithConfigLock: number;
  printersToPromoteCapabilityProvenance: number;
  unverifiedPrintersPreserved: number;
}

async function inspectLockState(db: Db): Promise<LockInspectionSummary> {
  const [
    studiosWithAdminManagedConfig,
    printersWithConfigLock,
    printersToPromoteCapabilityProvenance,
    unverifiedPrintersPreserved,
  ] = await Promise.all([
    db.collection('studios').countDocuments({ 'settings.adminManagedConfig': { $exists: true } }),
    db.collection('studio_printers').countDocuments({ configLock: { $exists: true } }),
    db.collection('studio_printers').countDocuments({
      'configLock.capabilitiesLocked': true,
      capabilityProvenance: { $ne: 'manual_verified' },
    }),
    db.collection('studio_printers').countDocuments({
      configLock: { $exists: true },
      'configLock.capabilitiesLocked': { $ne: true },
      capabilityProvenance: { $ne: 'manual_verified' },
    }),
  ]);

  return {
    studiosWithAdminManagedConfig,
    printersWithConfigLock,
    printersToPromoteCapabilityProvenance,
    unverifiedPrintersPreserved,
  };
}

export const removeAdminPrinterLocksMigration: SchemaMigration = {
  migrationId: REMOVE_ADMIN_PRINTER_LOCKS_MIGRATION_ID,
  version: '003',
  description:
    'Archive and unset obsolete studio settings.adminManagedConfig and studio_printers.configLock while promoting explicitly capabilitiesLocked printers to manual_verified.',
  backupPrerequisite:
    'Verified Atlas snapshot or mongodump of snapprint (studios, studio_printers) taken before --execute.',

  async plan(db: Db): Promise<MigrationPlanResult> {
    const summary = await inspectLockState(db);
    const hasPendingWork =
      summary.studiosWithAdminManagedConfig > 0 || summary.printersWithConfigLock > 0;

    return {
      hasPendingWork,
      compatibleWithTargetSchema: !hasPendingWork,
      blockers: [],
      summary: { ...summary },
    };
  },

  async apply(db: Db, ctx: MigrationExecutionContext): Promise<Record<string, unknown>> {
    await db.collection(ADMIN_LOCK_ARCHIVE_COLLECTION).createIndexes([
      {
        key: { migrationId: 1, collection: 1, targetId: 1 },
        unique: true,
        name: 'uid_lock_archive_target',
      },
    ]);

    const lockedStudios = await db
      .collection('studios')
      .find(
        { 'settings.adminManagedConfig': { $exists: true } },
        { projection: { _id: 0, id: 1, 'settings.adminManagedConfig': 1 } }
      )
      .toArray();

    const lockedPrinters = await db
      .collection('studio_printers')
      .find(
        { configLock: { $exists: true } },
        { projection: { _id: 0, studioId: 1, id: 1, configLock: 1, capabilityProvenance: 1 } }
      )
      .toArray();

    let studiosCleaned = 0;
    let printersCleaned = 0;
    let capabilitiesPromoted = 0;

    await runWithOptionalTransaction(ctx.client, async (session?: ClientSession) => {
      const sOpt = session ? { session } : {};

      for (const studio of lockedStudios) {
        const studioId = String(studio.id);
        await db.collection(ADMIN_LOCK_ARCHIVE_COLLECTION).updateOne(
          { migrationId: ctx.migrationId, collection: 'studios', targetId: studioId },
          {
            $setOnInsert: {
              migrationId: ctx.migrationId,
              collection: 'studios',
              targetId: studioId,
              adminManagedConfig: (studio.settings as { adminManagedConfig?: unknown })
                ?.adminManagedConfig,
              archivedAt: ctx.now,
            },
          },
          { upsert: true, ...sOpt }
        );
        const res = await db
          .collection('studios')
          .updateOne(
            { id: studioId, 'settings.adminManagedConfig': { $exists: true } },
            { $unset: { 'settings.adminManagedConfig': '' }, $set: { updatedAt: ctx.now } },
            sOpt
          );
        studiosCleaned += res.modifiedCount;
      }

      for (const printer of lockedPrinters) {
        const printerId = String(printer.id);
        const studioId = String(printer.studioId);
        const targetId = `${studioId}:${printerId}`;
        const lockObj = printer.configLock as { capabilitiesLocked?: boolean } | undefined;
        const shouldPromote =
          lockObj?.capabilitiesLocked === true &&
          printer.capabilityProvenance !== 'manual_verified';

        await db.collection(ADMIN_LOCK_ARCHIVE_COLLECTION).updateOne(
          { migrationId: ctx.migrationId, collection: 'studio_printers', targetId },
          {
            $setOnInsert: {
              migrationId: ctx.migrationId,
              collection: 'studio_printers',
              studioId,
              printerId,
              targetId,
              configLock: printer.configLock,
              previousCapabilityProvenance: printer.capabilityProvenance ?? null,
              promotedToManualVerified: shouldPromote,
              archivedAt: ctx.now,
            },
          },
          { upsert: true, ...sOpt }
        );

        const setFields: Record<string, unknown> = { updatedAt: ctx.now };
        if (shouldPromote) {
          setFields.capabilityProvenance = 'manual_verified';
          capabilitiesPromoted += 1;
        }
        const res = await db
          .collection('studio_printers')
          .updateOne(
            { studioId, id: printerId, configLock: { $exists: true } },
            { $unset: { configLock: '' }, $set: setFields },
            sOpt
          );
        printersCleaned += res.modifiedCount;
      }
    });

    return {
      studiosCleaned,
      printersCleaned,
      capabilitiesPromoted,
      archiveCollection: ADMIN_LOCK_ARCHIVE_COLLECTION,
    };
  },

  async verify(db: Db): Promise<{ ok: boolean; details: Record<string, unknown> }> {
    const summary = await inspectLockState(db);
    const ok = summary.studiosWithAdminManagedConfig === 0 && summary.printersWithConfigLock === 0;
    return {
      ok,
      details: { ...summary },
    };
  },
};
