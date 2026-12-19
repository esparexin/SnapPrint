import { describe, expect, it } from 'vitest';
import { hashPassword } from '@snapprint/domain/server';
import { AGENT_HEARTBEAT_TIMEOUT_MS } from './repositories/agent-device.repository.js';
import { createTestApp } from './auth-test-helper.js';
import { subscribeStudioEvents } from './studio-events.js';

describe('Printer Sync SSE & Contract Stability (apps/api)', () => {
  async function seedStudioWithAgent() {
    const ctx = await createTestApp();
    const hash = await hashPassword('Password123!');
    const userId = 'usr_sse_1';
    const studioId = 'std_sse_1';

    ctx.users.push({
      id: userId,
      email: 'sse_owner@example.com',
      name: 'Owner SSE',
      passwordHash: hash,
      status: 'active',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    ctx.studios.push({
      id: studioId,
      slug: 'sse-shop',
      name: 'SSE Print Shop',
      status: 'active',
      settings: { currency: 'INR', autoApproveOrders: false },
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
      payload: { email: 'sse_owner@example.com', password: 'Password123!' },
    });
    const cookie = loginRes.cookies[0];

    const keyRes = await ctx.app.inject({
      method: 'POST',
      url: `/studios/${studioId}/agent/pairing-keys`,
      headers: { cookie: `${cookie.name}=${cookie.value}` },
    });
    const enrollRes = await ctx.app.inject({
      method: 'POST',
      url: '/agent/enroll',
      payload: {
        pairingCode: keyRes.json().code,
        agentVersion: '0.2.9',
        hostname: 'SHOP-WIN11',
        osPlatform: 'win32',
      },
    });
    const { deviceToken, deviceId } = enrollRes.json() as {
      deviceToken: string;
      deviceId: string;
    };

    return { ...ctx, studioId, cookie, deviceToken, deviceId };
  }

  function makeDiscoveredPrinter(overrides: Record<string, unknown> = {}) {
    return {
      printerId: 'prn_hp_404',
      name: 'HP LaserJet M404',
      driverName: 'HP LaserJet M404 PCL 6',
      portName: 'USB001',
      isColorSupported: false,
      supportedPaperSizes: ['A4'],
      duplexSupport: 'supported',
      status: 'online',
      isDefaultOsPrinter: true,
      lastSeenAt: new Date().toISOString(),
      telemetry: {
        hardwareAlert: 'none',
        displayMessage: 'Ready',
        pendingQueueCount: 0,
        isUsbConnected: true,
      },
      ...overrides,
    };
  }

  it('suppresses duplicate printer.status_changed SSE events on unchanged 30s status_only syncs and emits on real transitions', async () => {
    const { app, db, studioId, deviceToken, deviceId } = await seedStudioWithAgent();

    // Register printer once -> emits initial change
    const events: string[] = [];
    const unsub = subscribeStudioEvents(studioId, (evt) => events.push(evt.type));

    const regRes = await app.inject({
      method: 'POST',
      url: '/agent/printers/register',
      headers: { 'x-device-token': deviceToken },
      payload: { printers: [makeDiscoveredPrinter()] },
    });
    expect(regRes.statusCode).toBe(200);
    expect(events).toEqual(['printer.status_changed']);

    // 10 consecutive status_only sync ticks with identical printer state -> 0 SSE emissions
    for (let i = 0; i < 10; i++) {
      const res = await app.inject({
        method: 'POST',
        url: '/agent/sync-printers',
        headers: { 'x-device-token': deviceToken },
        payload: {
          syncMode: 'status_only',
          timestamp: new Date().toISOString(),
          printers: [makeDiscoveredPrinter()],
        },
      });
      expect(res.statusCode).toBe(200);
    }
    expect(events).toHaveLength(1);

    // Real status/telemetry transition -> emits 1 SSE event
    const errRes = await app.inject({
      method: 'POST',
      url: '/agent/sync-printers',
      headers: { 'x-device-token': deviceToken },
      payload: {
        syncMode: 'status_only',
        timestamp: new Date().toISOString(),
        printers: [
          makeDiscoveredPrinter({
            status: 'error',
            telemetry: {
              hardwareAlert: 'paper_jam',
              displayMessage: 'Paper jam in tray 1',
              pendingQueueCount: 1,
              isUsbConnected: true,
            },
          }),
        ],
      },
    });
    expect(errRes.statusCode).toBe(200);
    expect(events).toHaveLength(2);

    // Repeating same error state -> 0 additional SSE events
    await app.inject({
      method: 'POST',
      url: '/agent/sync-printers',
      headers: { 'x-device-token': deviceToken },
      payload: {
        syncMode: 'status_only',
        timestamp: new Date().toISOString(),
        printers: [
          makeDiscoveredPrinter({
            status: 'error',
            telemetry: {
              hardwareAlert: 'paper_jam',
              displayMessage: 'Paper jam in tray 1',
              pendingQueueCount: 1,
              isUsbConnected: true,
            },
          }),
        ],
      },
    });
    expect(events).toHaveLength(2);

    // Simulate device recovering after heartbeat timeout -> emits 1 SSE event
    await db
      .collection('agent_devices')
      .updateOne(
        { deviceId },
        { $set: { lastHeartbeatAt: new Date(Date.now() - AGENT_HEARTBEAT_TIMEOUT_MS - 5_000) } }
      );
    const hbRes = await app.inject({
      method: 'POST',
      url: '/agent/heartbeat',
      headers: { 'x-device-token': deviceToken },
      payload: { agentVersion: '0.2.9' },
    });
    expect(hbRes.statusCode).toBe(200);
    expect(events).toHaveLength(3);

    unsub();
  });

  it('coerces legacy null optional strings and validates /devices and /agent/printers against shared schemas', async () => {
    const { app, db, studioId, cookie, deviceToken, deviceId } = await seedStudioWithAgent();
    await db
      .collection('agent_devices')
      .updateOne(
        { deviceId },
        { $set: { boundUserId: null, workstationLabel: '   ' } as Record<string, unknown> }
      );
    await app.inject({
      method: 'POST',
      url: '/agent/printers/register',
      headers: { 'x-device-token': deviceToken },
      payload: { printers: [makeDiscoveredPrinter()] },
    });
    await db
      .collection('studio_printers')
      .updateOne(
        { studioId, id: 'prn_hp_404' },
        { $set: { manufacturer: null, model: '', portName: null } as Record<string, unknown> }
      );

    const devRes = await app.inject({
      method: 'GET',
      url: `/studios/${studioId}/devices`,
      headers: { cookie: `${cookie.name}=${cookie.value}` },
    });
    expect(devRes.statusCode).toBe(200);
    expect(devRes.json().devices[0].boundUserId).toBeUndefined();
    expect(devRes.json().devices[0].workstationLabel).toBeUndefined();

    const agentPrnRes = await app.inject({
      method: 'GET',
      url: '/agent/printers',
      headers: { 'x-device-token': deviceToken },
    });
    expect(agentPrnRes.statusCode).toBe(200);
    expect(agentPrnRes.json().printers[0].manufacturer).toBeUndefined();
    expect(agentPrnRes.json().printers[0].model).toBeUndefined();
    expect(agentPrnRes.json().printers[0].portName).toBeUndefined();
  });
});
