import { describe, expect, it } from 'vitest';
import { createMockDb } from './mock-db.js';
import { listDeletedUsers } from './repositories/deleted-users.repository.js';
import { findUserMemberships } from './repositories/membership.repository.js';
import { listPlatformAuditLogs } from './repositories/platform-admin-audit.repository.js';
import { reduceJobAggRows } from './repositories/platform-admin-reports-list.repository.js';
import { getPlatformStudioDetails } from './repositories/platform-studio-details.repository.js';
import { listPlatformUsers } from './repositories/platform-user-admin.repository.js';
import { listEnrichedPrintJobsByStudio } from './repositories/print-job-queue.repository.js';
import { listStudioStaff } from './repositories/studio-staff.repository.js';

describe('Backend Display Projections & Missing-Relation Fallbacks (Issue #227)', () => {
  it('projects studioName, actorLabel, targetLabel, deletedByLabel, and customPaperSizes via batched lookups', async () => {
    const { db } = createMockDb();
    const now = new Date('2026-12-01T00:00:00.000Z');

    await db.collection('studios').insertOne({
      id: 'std_alpha',
      slug: 'alpha-print',
      name: 'Alpha Print',
      status: 'active',
      ownerUserId: 'usr_owner',
      settings: { currency: 'INR', autoApproveOrders: false, isAcceptingOrders: true },
      createdAt: now,
      updatedAt: now,
    });
    await db.collection('users').insertMany([
      {
        id: 'usr_admin',
        email: 'admin@snapprint.in',
        name: 'Super Admin',
        status: 'active',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'usr_owner',
        email: 'owner@alpha.in',
        name: 'Alpha Owner',
        status: 'active',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'usr_deleted',
        email: 'gone@alpha.in',
        name: 'Former Staff',
        status: 'deleted',
        deletedAt: now,
        deletedBy: 'usr_admin',
        createdAt: now,
        updatedAt: now,
      },
    ]);
    await db.collection('user_memberships').insertMany([
      {
        userId: 'usr_owner',
        studioId: 'std_alpha',
        role: 'studio_owner',
        status: 'active',
        createdAt: now,
      },
      {
        userId: 'usr_deleted',
        studioId: 'std_alpha',
        role: 'studio_staff',
        status: 'suspended',
        createdAt: now,
      },
      {
        userId: 'usr_orphan',
        studioId: 'std_alpha',
        role: 'studio_staff',
        status: 'active',
        createdAt: now,
      },
    ]);
    await db.collection('platform_audit_logs').insertMany([
      {
        id: 'aud_1',
        timestamp: now,
        actorId: 'usr_admin',
        action: 'studio.status_change',
        targetType: 'studio',
        targetId: 'std_alpha',
      },
      {
        id: 'aud_snapshot',
        timestamp: now,
        actorId: 'usr_admin',
        action: 'user.platform_admin_created',
        targetType: 'user',
        targetId: 'usr_owner',
        metadata: { actorName: 'Snapshot Admin', name: 'Snapshot Owner' },
      },
      {
        id: 'aud_missing',
        timestamp: now,
        actorId: 'usr_vanished',
        action: 'studio.status_change',
        targetType: 'studio',
        targetId: 'std_vanished',
      },
    ]);
    await db.collection('studio_printers').insertOne({
      id: 'prn_1',
      studioId: 'std_alpha',
      name: '',
      driverName: 'Generic',
      role: 'primary',
      isColorSupported: false,
      supportedPaperSizes: ['A4', 'cps_a1b2c3d4e5f6'],
      duplexSupport: 'unsupported',
      supportedDuplexSizes: [],
      capabilityProvenance: 'unverified',
      status: 'online',
      isDefaultOsPrinter: true,
      lastSeenAt: now,
      createdAt: now,
      updatedAt: now,
    });
    await db.collection('studio_paper_sizes').insertOne({
      id: 'cps_a1b2c3d4e5f6',
      studioId: 'std_alpha',
      printerId: 'prn_1',
      name: 'Photo 5x7',
      width: 5,
      height: 7,
      unit: 'in',
      isEnabled: true,
      createdAt: now,
      updatedAt: now,
    });
    await db.collection('print_jobs').insertOne({
      jobId: 'job_orphan_order',
      studioId: 'std_alpha',
      orderId: 'ord_missing_999',
      itemId: 'item_1',
      assetId: 'ast_1',
      targetPrinterId: 'prn_1',
      printerName: 'Canon LBP',
      colorMode: 'bw',
      paperSize: 'A4',
      sides: 'single',
      copies: 1,
      filename: 'doc.pdf',
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    });

    const memberships = await findUserMemberships(db, 'usr_owner');
    expect(memberships[0]?.studioName).toBe('Alpha Print');

    const platformUsers = await listPlatformUsers(db, 50);
    const ownerRow = platformUsers.users.find((u) => u.id === 'usr_owner');
    expect(ownerRow?.studioName).toBe('Alpha Print');

    const deleted = await listDeletedUsers(db, {});
    expect(deleted.users[0]?.studioName).toBe('Alpha Print');
    expect(deleted.users[0]?.deletedByLabel).toBe('Super Admin');

    const audit = await listPlatformAuditLogs(db, 50);
    const resolvedAudit = audit.auditLogs.find((a) => a.id === 'aud_1');
    const snapshotAudit = audit.auditLogs.find((a) => a.id === 'aud_snapshot');
    const missingAudit = audit.auditLogs.find((a) => a.id === 'aud_missing');
    expect(resolvedAudit?.actorLabel).toBe('Super Admin (current)');
    expect(resolvedAudit?.targetLabel).toBe('Alpha Print (current)');
    expect(snapshotAudit?.actorLabel).toBe('Snapshot Admin');
    expect(snapshotAudit?.targetLabel).toBe('Snapshot Owner');
    expect(missingAudit?.actorLabel).toBe('Unknown Actor');
    expect(missingAudit?.targetLabel).toBe('Unavailable studio');

    const details = await getPlatformStudioDetails(db, 'std_alpha');
    expect(details?.printers[0]?.name).toBe('Unknown Printer');
    expect(details?.printers[0]?.customPaperSizes?.[0]?.name).toBe('Photo 5x7');

    const jobsRes = await listEnrichedPrintJobsByStudio(db, 'std_alpha');
    expect(jobsRes.jobs[0]?.orderNumber).toBe('Order Unavailable');

    const staff = await listStudioStaff(db, 'std_alpha');
    const orphanStaff = staff.find((s) => s.userId === 'usr_orphan');
    expect(orphanStaff?.email).toBeUndefined();
    expect(orphanStaff?.name).toBe('Unknown Staff Member');

    const agg = reduceJobAggRows([
      {
        _id: { status: 'completed', targetPrinterId: 'prn_missing_name' },
        jobsCount: 1,
        pagesCount: 4,
        copiesCount: 1,
      },
    ]);
    expect(agg.byPrinter[0]?.printerName).toBe('Unknown Printer');
  });
});
