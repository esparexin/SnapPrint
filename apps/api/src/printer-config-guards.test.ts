import { describe, expect, it } from 'vitest';
import { createTestApp, seedTestStudio } from './auth-test-helper.js';

describe('Printer Config Guards, Print Modes & Legacy Sync Preservation (PR 1)', () => {
  it('preserves pre-fix printer supportedPaperSizes across status_only sync and blocks per-printer admin locks', async () => {
    const ctx = await createTestApp();
    const { studioId, cookies } = await seedTestStudio(ctx, 'std_legacy_lock');
    const now = new Date();
    await ctx.db.collection('agent_devices').insertOne({
      deviceId: 'dev_leg_1',
      studioId,
      deviceToken: 'dvt_leg_1',
      hostname: 'LEGACY-PC',
      osPlatform: 'win32',
      agentVersion: '0.2.6',
      status: 'active',
      lastHeartbeatAt: now,
      createdAt: now,
    });
    await ctx.db.collection('studio_printers').insertMany([
      {
        id: 'prn_legacy',
        studioId,
        deviceId: 'dev_leg_1',
        name: 'Legacy Configured',
        driverName: 'Legacy',
        role: 'primary',
        isColorSupported: false,
        supportedPaperSizes: ['A4', 'legal'],
        duplexSupport: 'unsupported',
        status: 'online',
        isDefaultOsPrinter: true,
        lastSeenAt: now,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'prn_admin_locked',
        studioId,
        deviceId: 'dev_leg_1',
        name: 'Admin Locked',
        driverName: 'Locked',
        role: 'backup',
        isColorSupported: false,
        supportedPaperSizes: ['A4'],
        duplexSupport: 'unsupported',
        configLock: { managedByAdmin: true, paperSizesLocked: true, capabilitiesLocked: true },
        status: 'online',
        isDefaultOsPrinter: false,
        lastSeenAt: now,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'prn_color_flex',
        studioId,
        deviceId: 'dev_leg_1',
        name: 'Epson Color',
        driverName: 'Epson',
        role: 'backup',
        isColorSupported: true,
        printMode: 'both',
        supportedPaperSizes: ['A4', 'A3'],
        duplexSupport: 'supported',
        supportedDuplexSizes: ['A4', 'A3'],
        status: 'online',
        isDefaultOsPrinter: false,
        lastSeenAt: now,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    await ctx.app.inject({
      method: 'POST',
      url: '/agent/sync-printers',
      headers: { 'x-device-token': 'dvt_leg_1' },
      payload: {
        syncMode: 'status_only',
        timestamp: now.toISOString(),
        printers: [
          {
            printerId: 'prn_legacy',
            name: 'Legacy Configured',
            driverName: 'Legacy',
            isColorSupported: false,
            supportedPaperSizes: ['A4'],
            status: 'online',
            isDefaultOsPrinter: true,
            lastSeenAt: now.toISOString(),
          },
        ],
      },
    });
    const legDoc = await ctx.db
      .collection('studio_printers')
      .findOne({ studioId, id: 'prn_legacy' });
    expect(legDoc?.supportedPaperSizes).toEqual(['A4', 'legal']);

    await ctx.app.inject({
      method: 'POST',
      url: '/agent/printers/register',
      headers: { 'x-device-token': 'dvt_leg_1' },
      payload: {
        printers: [
          {
            printerId: 'prn_legacy',
            name: 'Legacy Configured',
            driverName: 'Legacy',
            isColorSupported: false,
            supportedPaperSizes: ['A4'],
            status: 'online',
            isDefaultOsPrinter: true,
            lastSeenAt: now.toISOString(),
          },
        ],
      },
    });
    const reregDoc = await ctx.db
      .collection('studio_printers')
      .findOne({ studioId, id: 'prn_legacy' });
    expect(reregDoc?.supportedPaperSizes).toEqual(['A4', 'legal']);

    const lockedPatch = await ctx.app.inject({
      method: 'PATCH',
      url: `/studios/${studioId}/printers/prn_admin_locked/configuration`,
      cookies,
      payload: { supportedPaperSizes: ['A4', 'A3'] },
    });
    expect(lockedPatch.statusCode).toBe(403);
    expect(lockedPatch.json().code).toBe('ADMIN_MANAGED_CONFIG');

    const lockedCps = await ctx.app.inject({
      method: 'POST',
      url: `/studios/${studioId}/paper-sizes`,
      cookies,
      payload: {
        printerId: 'prn_admin_locked',
        name: 'Poster',
        width: 12,
        height: 18,
        unit: 'in',
      },
    });
    expect(lockedCps.statusCode).toBe(403);

    const badKeys = await ctx.app.inject({
      method: 'PATCH',
      url: `/studios/${studioId}/printers/prn_color_flex/configuration`,
      cookies,
      payload: {
        printRates: {
          invalid_size: { black_and_white: { singleSidedMinor: 200, doubleSidedMinor: 300 } },
        },
      },
    });
    expect(badKeys.statusCode).toBe(400);

    const intersectDuplex = await ctx.app.inject({
      method: 'PATCH',
      url: `/studios/${studioId}/printers/prn_color_flex/configuration`,
      cookies,
      payload: {
        supportedPaperSizes: ['A4'],
        supportedDuplexSizes: ['A4', 'A3'],
        printMode: 'color_only',
        printRates: { A4: { color: { singleSidedMinor: 1200, doubleSidedMinor: 2000 } } },
      },
    });
    expect(intersectDuplex.statusCode).toBe(200);
    expect(intersectDuplex.json().printer.supportedDuplexSizes).toEqual(['A4']);
    expect(intersectDuplex.json().printer.printMode).toBe('color_only');
    await ctx.app.close();
  });
});
