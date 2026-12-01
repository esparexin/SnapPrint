import { describe, expect, it } from 'vitest';
import { hashPassword } from '@snapprint/domain';
import { createTestApp } from './auth-test-helper.js';

describe('Selective Printer Discovery & Registration (apps/api)', () => {
  async function seedEnrolledStudio(adminManaged = false) {
    const ctx = await createTestApp();
    const userId = 'usr_sel_owner';
    const studioId = 'std_sel_test';
    ctx.users.push({
      id: userId,
      email: 'sel_owner@example.com',
      name: 'Owner Sel',
      passwordHash: await hashPassword('Password123!'),
      status: 'active',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    ctx.studios.push({
      id: studioId,
      slug: 'sel-prints',
      name: 'Sel Prints',
      status: 'active',
      settings: { currency: 'INR', autoApproveOrders: false, adminManagedConfig: adminManaged },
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
      payload: { email: 'sel_owner@example.com', password: 'Password123!' },
    });
    const cookie = `${loginRes.cookies[0].name}=${loginRes.cookies[0].value}`;
    const keyRes = await ctx.app.inject({
      method: 'POST',
      url: `/studios/${studioId}/agent/pairing-keys`,
      headers: { cookie },
    });
    const enrollRes = await ctx.app.inject({
      method: 'POST',
      url: '/agent/enroll',
      payload: {
        pairingCode: keyRes.json().code,
        agentVersion: '0.2.0',
        hostname: 'SHOP-PC-1',
        osPlatform: 'win32',
      },
    });
    const { deviceToken, deviceId } = enrollRes.json() as {
      deviceToken: string;
      deviceId: string;
    };
    return { ...ctx, studioId, cookie, deviceToken, deviceId };
  }

  function makePrinter(id: string, name: string, status: 'online' | 'offline' = 'online') {
    return {
      printerId: id,
      name,
      driverName: `${name} Driver`,
      manufacturer: 'EPSON',
      model: 'L3250',
      portName: id.includes('usb') ? 'USB001' : '192.168.1.50',
      connectionType: id.includes('usb') ? 'usb' : 'network',
      isColorSupported: true,
      supportedPaperSizes: ['A4'],
      duplexSupport: 'unsupported',
      status,
      isDefaultOsPrinter: false,
      lastSeenAt: new Date().toISOString(),
    };
  }

  it('status_only discovery sync never auto-registers unselected printers', async () => {
    const { app, studioId, cookie, deviceToken } = await seedEnrolledStudio();
    const syncRes = await app.inject({
      method: 'POST',
      url: '/agent/sync-printers',
      headers: { 'x-device-token': deviceToken },
      payload: {
        syncMode: 'status_only',
        timestamp: new Date().toISOString(),
        printers: [
          makePrinter('epson_usb', 'EPSON L3250'),
          makePrinter('canon_net', 'Canon LBP226'),
        ],
      },
    });
    expect(syncRes.statusCode).toBe(200);
    expect(syncRes.json().syncedCount).toBe(0);

    const agentList = await app.inject({
      method: 'GET',
      url: '/agent/printers',
      headers: { 'x-device-token': deviceToken },
    });
    expect(agentList.json().printers).toHaveLength(0);
    const webList = await app.inject({
      method: 'GET',
      url: `/studios/${studioId}/printers`,
      headers: { cookie },
    });
    expect(webList.json().printers).toHaveLength(0);
  });

  it('registers selected subset once and preserves operator role, rates, and manual duplex', async () => {
    const { app, db, studioId, cookie, deviceToken } = await seedEnrolledStudio();
    const p1 = makePrinter('epson_usb', 'EPSON L3250');
    const p2 = makePrinter('canon_net', 'Canon LBP226');

    const regRes = await app.inject({
      method: 'POST',
      url: '/agent/printers/register',
      headers: { 'x-device-token': deviceToken },
      payload: { printers: [p1, p2] },
    });
    expect(regRes.statusCode).toBe(200);
    expect(regRes.json().registeredCount).toBe(2);

    await app.inject({
      method: 'PATCH',
      url: `/studios/${studioId}/printers/epson_usb/role`,
      headers: { cookie },
      payload: { role: 'active_color' },
    });
    await db.collection('studio_printers').updateOne(
      { studioId, id: 'epson_usb' },
      {
        $set: {
          duplexSupport: 'supported',
          capabilityProvenance: 'manual_verified',
          printRates: { singleBwPaise: 300 },
        },
      }
    );

    await app.inject({
      method: 'POST',
      url: '/agent/printers/register',
      headers: { 'x-device-token': deviceToken },
      payload: { printers: [p1] },
    });
    const list = (
      await app.inject({ method: 'GET', url: `/studios/${studioId}/printers`, headers: { cookie } })
    ).json().printers;
    expect(list).toHaveLength(2);
    const epson = list.find((x: { id: string }) => x.id === 'epson_usb');
    expect(epson.role).toBe('active_color');
    expect(epson.duplexSupport).toBe('supported');
    expect(epson.capabilityProvenance).toBe('manual_verified');
    expect(epson.printRates.singleBwPaise).toBe(300);
    expect(epson.portName).toBe('USB001');
  });

  it('handles offline recovery, OS uninstall preservation, and stale heartbeat', async () => {
    const { app, db, studioId, cookie, deviceToken, deviceId } = await seedEnrolledStudio();
    const online = makePrinter('epson_usb', 'EPSON L3250', 'online');
    const offline = makePrinter('epson_usb', 'EPSON L3250', 'offline');
    const postSync = (printers: ReturnType<typeof makePrinter>[]) =>
      app.inject({
        method: 'POST',
        url: '/agent/sync-printers',
        headers: { 'x-device-token': deviceToken },
        payload: { syncMode: 'status_only', timestamp: new Date().toISOString(), printers },
      });
    const getFirst = async () =>
      (
        await app.inject({
          method: 'GET',
          url: `/studios/${studioId}/printers`,
          headers: { cookie },
        })
      ).json().printers[0];

    await app.inject({
      method: 'POST',
      url: '/agent/printers/register',
      headers: { 'x-device-token': deviceToken },
      payload: { printers: [online] },
    });
    await postSync([offline]);
    expect((await getFirst()).status).toBe('offline');
    expect((await getFirst()).isOsInstalled).toBe(true);

    await postSync([online]);
    expect((await getFirst()).status).toBe('online');

    await postSync([]);
    expect((await getFirst()).isOsInstalled).toBe(false);
    expect((await getFirst()).status).toBe('offline');

    await postSync([online]);
    await db
      .collection('agent_devices')
      .updateOne({ deviceId }, { $set: { lastHeartbeatAt: new Date(Date.now() - 180_000) } });
    expect((await getFirst()).status).toBe('offline');
  });

  it('supports DELETE /agent/printers/:printerId and enforces auth and admin lock', async () => {
    const unauth = await (
      await createTestApp()
    ).app.inject({ method: 'POST', url: '/agent/printers/register', payload: { printers: [] } });
    expect(unauth.statusCode).toBe(401);

    const locked = await seedEnrolledStudio(true);
    const lockRes = await locked.app.inject({
      method: 'POST',
      url: '/agent/printers/register',
      headers: { 'x-device-token': locked.deviceToken },
      payload: { printers: [makePrinter('epson_usb', 'EPSON L3250')] },
    });
    expect(lockRes.statusCode).toBe(403);

    const { app, studioId, cookie, deviceToken } = await seedEnrolledStudio(false);
    await app.inject({
      method: 'POST',
      url: '/agent/printers/register',
      headers: { 'x-device-token': deviceToken },
      payload: { printers: [makePrinter('epson_usb', 'EPSON L3250')] },
    });
    const delRes = await app.inject({
      method: 'DELETE',
      url: '/agent/printers/epson_usb',
      headers: { 'x-device-token': deviceToken },
    });
    expect(delRes.statusCode).toBe(200);
    const list = (
      await app.inject({ method: 'GET', url: `/studios/${studioId}/printers`, headers: { cookie } })
    ).json().printers;
    expect(list).toHaveLength(0);
  });
});
