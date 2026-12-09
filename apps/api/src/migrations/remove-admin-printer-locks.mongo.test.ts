import { afterAll, afterEach, describe, expect, it } from 'vitest';
import {
  ADMIN_LOCK_ARCHIVE_COLLECTION,
  REMOVE_ADMIN_PRINTER_LOCKS_MIGRATION_ID,
  removeAdminPrinterLocksMigration,
  runMigrations,
} from './index.js';
import {
  createRealMongoTestContext,
  RealMongoTestContext,
  stopSharedTestMongoServer,
} from '../test-mongo-helper.js';

describe('Real MongoDB: Remove Admin Printer Locks Migration (003)', () => {
  let ctx: RealMongoTestContext | null = null;

  afterEach(async () => {
    if (ctx) {
      await ctx.cleanup();
      ctx = null;
    }
  });

  afterAll(async () => {
    await stopSharedTestMongoServer();
  });

  it('dry-runs cleanly, archives & removes lock fields, promotes only capabilitiesLocked printers, and is idempotent', async () => {
    ctx = await createRealMongoTestContext();
    const { db, client } = ctx;
    const now = new Date('2026-12-08T10:00:00.000Z');

    await db.collection('studios').insertOne({
      id: 'std_mig_1',
      slug: 'mig-studio',
      name: 'Migration Studio',
      status: 'active',
      settings: {
        currency: 'INR',
        autoApproveOrders: false,
        adminManagedConfig: true,
        printRates: { A4: { black_and_white: { singleSidedMinor: 200, doubleSidedMinor: 350 } } },
      },
      createdAt: now,
      updatedAt: now,
    });

    await db.collection('studio_printers').insertMany([
      {
        id: 'prn_cap_locked',
        studioId: 'std_mig_1',
        name: 'Admin Color Verified',
        driverName: 'Epson',
        role: 'primary',
        isColorSupported: true,
        supportedPaperSizes: ['A4', 'A3'],
        duplexSupport: 'supported',
        supportedDuplexSizes: ['A4'],
        capabilityProvenance: 'driver_query',
        assignmentType: 'admin_assigned',
        configLock: {
          managedByAdmin: true,
          paperSizesLocked: true,
          capabilitiesLocked: true,
          updatedBy: 'usr_admin',
          updatedAt: now.toISOString(),
        },
        status: 'online',
        isDefaultOsPrinter: false,
        lastSeenAt: now,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'prn_unverified',
        studioId: 'std_mig_1',
        name: 'Unverified Hardware',
        driverName: 'Generic',
        role: 'backup',
        isColorSupported: false,
        supportedPaperSizes: ['A4'],
        duplexSupport: 'unknown',
        supportedDuplexSizes: [],
        capabilityProvenance: 'unverified',
        assignmentType: 'agent_discovered',
        configLock: {
          managedByAdmin: true,
          paperSizesLocked: true,
          capabilitiesLocked: false,
        },
        status: 'online',
        isDefaultOsPrinter: true,
        lastSeenAt: now,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const dryRun = await runMigrations(db, [removeAdminPrinterLocksMigration]);
    expect(dryRun[0]).toMatchObject({
      migrationId: REMOVE_ADMIN_PRINTER_LOCKS_MIGRATION_ID,
      mode: 'dry-run',
      action: 'pending',
      plan: {
        hasPendingWork: true,
        compatibleWithTargetSchema: false,
        summary: {
          studiosWithAdminManagedConfig: 1,
          printersWithConfigLock: 2,
          printersToPromoteCapabilityProvenance: 1,
          unverifiedPrintersPreserved: 1,
        },
      },
    });

    // Dry-run must not mutate records
    const preStudio = await db.collection('studios').findOne({ id: 'std_mig_1' });
    expect(preStudio?.settings?.adminManagedConfig).toBe(true);

    const applied = await runMigrations(db, [removeAdminPrinterLocksMigration], {
      execute: true,
      backupConfirmed: true,
      client,
    });
    expect(applied[0]).toMatchObject({
      migrationId: REMOVE_ADMIN_PRINTER_LOCKS_MIGRATION_ID,
      action: 'applied',
      verification: { ok: true },
      appliedSummary: {
        studiosCleaned: 1,
        printersCleaned: 2,
        capabilitiesPromoted: 1,
      },
    });

    const postStudio = await db.collection('studios').findOne({ id: 'std_mig_1' });
    expect(postStudio?.settings?.adminManagedConfig).toBeUndefined();
    expect(postStudio?.settings?.printRates?.A4?.black_and_white?.singleSidedMinor).toBe(200);

    const capLockedPrn = await db
      .collection('studio_printers')
      .findOne({ studioId: 'std_mig_1', id: 'prn_cap_locked' });
    expect(capLockedPrn?.configLock).toBeUndefined();
    expect(capLockedPrn?.capabilityProvenance).toBe('manual_verified');
    expect(capLockedPrn?.supportedPaperSizes).toEqual(['A4', 'A3']);
    expect(capLockedPrn?.assignmentType).toBe('admin_assigned');

    const unverifiedPrn = await db
      .collection('studio_printers')
      .findOne({ studioId: 'std_mig_1', id: 'prn_unverified' });
    expect(unverifiedPrn?.configLock).toBeUndefined();
    expect(unverifiedPrn?.capabilityProvenance).toBe('unverified');

    const archiveDocs = await db.collection(ADMIN_LOCK_ARCHIVE_COLLECTION).find({}).toArray();
    expect(archiveDocs).toHaveLength(3);

    // Repeat execution is idempotent
    const secondRun = await runMigrations(db, [removeAdminPrinterLocksMigration], {
      execute: true,
      backupConfirmed: true,
      client,
    });
    expect(secondRun[0]?.action).toBe('already_applied');
  });
});
