import { beforeEach, describe, expect, it } from 'vitest';
import { DiscoveredPrinter } from '@snapprint/contracts';
import { hashPassword } from '@snapprint/domain/server';
import { createTestApp, TestAuthContext } from '../auth-test-helper.js';
import {
  deleteStudioPrinter,
  listStudioPrinters,
  syncDiscoveredPrinters,
} from './printer.repository.js';
import { PRINT_JOBS_COLLECTION } from './print-job.repository.js';

function mockPrinter(
  printerId: string,
  name: string,
  driverName: string,
  extra?: Partial<DiscoveredPrinter>
): DiscoveredPrinter {
  return {
    printerId,
    name,
    driverName,
    connectionType: 'usb',
    isColorSupported: extra?.isColorSupported ?? false,
    supportedPaperSizes: extra?.supportedPaperSizes ?? ['A4'],
    duplexSupport: 'unknown',
    supportedDuplexSizes: [],
    capabilityProvenance: 'unverified',
    status: extra?.status ?? 'online',
    isDefaultOsPrinter: extra?.isDefaultOsPrinter ?? false,
    lastSeenAt: new Date().toISOString(),
    ...extra,
  };
}

describe('Printer Removal & Reconciliation (Repository & Route)', () => {
  let ctx: TestAuthContext;
  const studioId = 'std_removal_test';

  async function seedStudioOwner() {
    const hash = await hashPassword('Password123!');
    const userId = 'user_owner_printers_removal';

    ctx.users.push({
      id: userId,
      email: 'owner_removal@example.com',
      name: 'Owner Ramesh',
      passwordHash: hash,
      status: 'active',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    ctx.studios.push({
      id: studioId,
      slug: 'removal-prints',
      name: 'Removal Prints',
      status: 'active',
      settings: {
        currency: 'INR',
        maxActivePrinters: 2,
        autoApproveOrders: false,
      },
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    ctx.memberships.push({
      userId,
      studioId,
      role: 'studio_owner',
      status: 'active',
      createdAt: new Date(),
    });

    const loginRes = await ctx.app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: 'owner_removal@example.com', password: 'Password123!' },
    });
    const cookie = loginRes.cookies[0];
    return { cookie };
  }

  beforeEach(async () => {
    ctx = await createTestApp();
  });

  it('prunes disconnected/uninstalled printers when agent syncs updated printer list', async () => {
    const printer1 = mockPrinter('prn_1', 'Epson L3150 Series', 'Epson L3150', {
      isColorSupported: true,
    });
    const printer2 = mockPrinter('prn_2', 'HP LaserJet Pro', 'HP LaserJet', {
      isColorSupported: false,
    });

    // 1. Initial sync with two physical printers
    await syncDiscoveredPrinters(ctx.db, studioId, [printer1, printer2], 'dev_workstation_1');
    let printers = await listStudioPrinters(ctx.db, studioId);
    expect(printers).toHaveLength(2);

    // 2. User removes HP LaserJet Pro in Windows, agent reports only Epson
    await syncDiscoveredPrinters(ctx.db, studioId, [printer1], 'dev_workstation_1');
    printers = await listStudioPrinters(ctx.db, studioId);
    expect(printers).toHaveLength(1);
    expect(printers[0].id).toBe('prn_1');

    // 3. User removes Epson as well (0 physical printers remaining)
    await syncDiscoveredPrinters(ctx.db, studioId, [], 'dev_workstation_1');
    printers = await listStudioPrinters(ctx.db, studioId);
    expect(printers).toHaveLength(0);
  });

  it('deleteStudioPrinter removes printer, fails pending jobs, and promotes next printer to active', async () => {
    const printer1 = mockPrinter('prn_active', 'Epson L3150', 'Epson', { isColorSupported: true });
    const printer2 = mockPrinter('prn_backup', 'Canon G2010', 'Canon', { isColorSupported: false });

    await syncDiscoveredPrinters(ctx.db, studioId, [printer1, printer2], 'dev_workstation_1');
    await ctx.db.collection(PRINT_JOBS_COLLECTION).insertOne({
      jobId: 'job_pending_1',
      studioId,
      targetPrinterId: 'prn_active',
      status: 'pending',
      createdAt: new Date(),
    });

    const deleted = await deleteStudioPrinter(ctx.db, studioId, 'prn_active');
    expect(deleted).toBe(true);

    const remaining = await listStudioPrinters(ctx.db, studioId);
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe('prn_backup');
    expect(remaining[0].role).toBe('primary');

    const job = await ctx.db.collection(PRINT_JOBS_COLLECTION).findOne({ jobId: 'job_pending_1' });
    expect(job?.status).toBe('failed');
    expect(job?.errorMessage).toContain('PRINTER_NOT_FOUND');
  });

  it('DELETE /studios/:studioId/printers/:printerId endpoint allows operators to delete a printer', async () => {
    const { cookie } = await seedStudioOwner();
    const printer = mockPrinter('prn_manual', 'Brother HL-1210W', 'Brother');
    await syncDiscoveredPrinters(ctx.db, studioId, [printer], 'dev_workstation_1');

    const res = await ctx.app.inject({
      method: 'DELETE',
      url: `/studios/${studioId}/printers/prn_manual`,
      cookies: { [cookie.name]: cookie.value },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.success).toBe(true);
    expect(body.printerId).toBe('prn_manual');

    const printers = await listStudioPrinters(ctx.db, studioId);
    expect(printers).toHaveLength(0);
  });
});
