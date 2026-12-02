import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, seedTestStudio, TestAuthContext } from './auth-test-helper.js';

describe('Printer Status & Hostname Resolution Routes (apps/api)', () => {
  let ctx: TestAuthContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('supports deactivating/reactivating printers via configuration and resolves deviceHostname', async () => {
    const { studioId, cookies } = await seedTestStudio(ctx, 'studio_cfg_test');

    await ctx.db.collection('agent_devices').insertOne({
      deviceId: 'dev_host_01',
      studioId,
      hostname: 'COUNTER-WIN-PC',
      osPlatform: 'win32',
      agentVersion: '0.2.1',
      deviceToken: 'tok_host_01',
      status: 'active',
      lastHeartbeatAt: new Date(),
      createdAt: new Date(),
    });
    await ctx.db.collection('studio_printers').insertOne({
      id: 'prn_status_test',
      studioId,
      deviceId: 'dev_host_01',
      name: 'Epson L3250',
      driverName: 'Epson Driver',
      role: 'active_color',
      isColorSupported: true,
      supportedPaperSizes: ['A4'],
      duplexSupport: 'unsupported',
      supportedDuplexSizes: [],
      capabilityProvenance: 'manual_verified',
      status: 'online',
      isDefaultOsPrinter: true,
      isEnabled: true,
      lastSeenAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const deactivateRes = await ctx.app.inject({
      method: 'PATCH',
      url: `/studios/${studioId}/printers/prn_status_test/configuration`,
      cookies,
      payload: { isEnabled: false },
    });
    expect(deactivateRes.statusCode).toBe(200);
    expect(deactivateRes.json().printer.isEnabled).toBe(false);

    const listRes = await ctx.app.inject({
      method: 'GET',
      url: `/studios/${studioId}/printers`,
      cookies,
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().printers[0].isEnabled).toBe(false);
    expect(listRes.json().printers[0].deviceHostname).toBe('COUNTER-WIN-PC');

    const reactivateRes = await ctx.app.inject({
      method: 'PATCH',
      url: `/studios/${studioId}/printers/prn_status_test/configuration`,
      cookies,
      payload: { isEnabled: true, role: 'active_bw' },
    });
    expect(reactivateRes.statusCode).toBe(200);
    expect(reactivateRes.json().printer.isEnabled).toBe(true);
    expect(reactivateRes.json().printer.role).toBe('active_bw');
  });
});
