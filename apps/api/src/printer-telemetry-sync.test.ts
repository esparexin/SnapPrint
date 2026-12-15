import { describe, expect, it } from 'vitest';
import { AgentSyncPrintersRequestSchema } from '@snapprint/contracts';
import { hashPassword } from '@snapprint/domain/server';
import { createTestApp } from './auth-test-helper.js';

describe('Native Print Service Telemetry Sync (apps/api)', () => {
  it('accepts physical USB and network hardware telemetry and rejects unmapped legacy alerts', async () => {
    const now = new Date().toISOString();
    const invalid = AgentSyncPrintersRequestSchema.safeParse({
      timestamp: now,
      printers: [
        {
          printerId: 'canon_lbp226',
          name: 'Canon LBP226',
          driverName: 'Canon Generic',
          status: 'warning',
          lastSeenAt: now,
          telemetry: { hardwareAlert: 'hardware_error' },
        },
      ],
    });
    expect(invalid.success).toBe(false);

    const ctx = await createTestApp();
    const userId = 'user_owner_telemetry';
    const studioId = 'std_telemetry_test';
    ctx.users.push({
      id: userId,
      email: 'telemetry@example.com',
      name: 'Vikram',
      passwordHash: await hashPassword('Password123!'),
      status: 'active',
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    ctx.studios.push({
      id: studioId,
      slug: 'vikram-telemetry',
      name: 'Vikram Mobiles',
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
      payload: { email: 'telemetry@example.com', password: 'Password123!' },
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
        agentVersion: '0.1.9',
        hostname: 'STUDIO-PC',
        osPlatform: 'win32',
      },
    });

    const syncRes = await ctx.app.inject({
      method: 'POST',
      url: '/agent/sync-printers',
      headers: { 'x-device-token': enrollRes.json().deviceToken },
      payload: {
        timestamp: now,
        printers: [
          {
            printerId: 'epson_l3250_series',
            name: 'EPSON L3250 Series',
            driverName: 'EPSON L3250 Series',
            connectionType: 'usb',
            isColorSupported: true,
            supportedPaperSizes: ['A4', '4x6'],
            duplexSupport: 'unsupported',
            status: 'online',
            isDefaultOsPrinter: true,
            lastSeenAt: now,
            telemetry: {
              hardwareAlert: 'none',
              displayMessage: 'Ready',
              pendingQueueCount: 0,
              isUsbConnected: true,
            },
          },
          {
            printerId: 'canon_lbp226',
            name: 'Canon LBP226',
            driverName: 'Canon Generic Plus',
            connectionType: 'network',
            isColorSupported: false,
            supportedPaperSizes: ['A4'],
            duplexSupport: 'supported',
            status: 'error',
            isDefaultOsPrinter: false,
            lastSeenAt: now,
            telemetry: {
              hardwareAlert: 'user_intervention',
              displayMessage: 'Printer status: user intervention',
              pendingQueueCount: 1,
              isUsbConnected: false,
            },
          },
        ],
      },
    });
    expect(syncRes.statusCode).toBe(200);
    expect(syncRes.json().syncedCount).toBe(2);

    const listRes = await ctx.app.inject({
      method: 'GET',
      url: `/studios/${studioId}/printers`,
      headers: { cookie: `${cookie.name}=${cookie.value}` },
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().printers).toHaveLength(2);
  });
});
