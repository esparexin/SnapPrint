import { describe, expect, it } from 'vitest';
import { hashPassword } from '@snapprint/domain/server';
import { createTestApp } from './auth-test-helper.js';

describe('Printer Unlimited Fleet & Multi-Activation API', () => {
  async function seedStudioOwner() {
    const ctx = await createTestApp();
    const hash = await hashPassword('Password123!');
    const userId = 'user_owner_unlimited_fleet';
    const studioId = 'studio_unlimited_fleet_test';

    ctx.users.push({
      id: userId,
      email: 'owner_unlimited@example.com',
      name: 'Owner Unlimited',
      passwordHash: hash,
      status: 'active',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    ctx.studios.push({
      id: studioId,
      slug: 'unlimited-prints',
      name: 'Unlimited Prints',
      status: 'active',
      settings: {
        currency: 'INR',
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
      payload: { email: 'owner_unlimited@example.com', password: 'Password123!' },
    });
    const cookie = loginRes.cookies[0];

    return { ...ctx, userId, studioId, cookie };
  }

  it('supports activating multiple printers without arbitrary hardcoded limits', async () => {
    const { app, studioId, cookie } = await seedStudioOwner();
    const now = new Date().toISOString();

    const keyRes = await app.inject({
      method: 'POST',
      url: `/studios/${studioId}/agent/pairing-keys`,
      headers: { cookie: `${cookie.name}=${cookie.value}` },
    });
    const { code } = keyRes.json();

    const enrollRes = await app.inject({
      method: 'POST',
      url: '/agent/enroll',
      payload: {
        pairingCode: code,
        agentVersion: '1.2.0',
        hostname: 'DESKTOP-MULTI-PRINT',
        osPlatform: 'win32',
      },
    });
    const { deviceToken } = enrollRes.json();

    const syncRes = await app.inject({
      method: 'POST',
      url: '/agent/sync-printers',
      headers: { 'x-device-token': deviceToken },
      payload: {
        printers: [
          {
            printerId: 'prn_c1',
            name: 'Canon Color 1',
            driverName: 'Canon Generic',
            isColorSupported: true,
            supportedPaperSizes: ['A4'],
            duplexSupport: 'supported',
            supportedDuplexSizes: ['A4'],
            status: 'online',
            lastSeenAt: now,
          },
          {
            printerId: 'prn_bw1',
            name: 'HP LaserJet 1',
            driverName: 'HP Mono',
            isColorSupported: false,
            supportedPaperSizes: ['A4'],
            duplexSupport: 'unsupported',
            supportedDuplexSizes: [],
            status: 'online',
            lastSeenAt: now,
          },
          {
            printerId: 'prn_bw2',
            name: 'HP LaserJet 2',
            driverName: 'HP Mono',
            isColorSupported: false,
            supportedPaperSizes: ['A4'],
            duplexSupport: 'unsupported',
            supportedDuplexSizes: [],
            status: 'online',
            lastSeenAt: now,
          },
        ],
        timestamp: now,
      },
    });
    expect(syncRes.statusCode).toBe(200);

    const headers = { cookie: `${cookie.name}=${cookie.value}` };
    const [r1, r2, r3] = await Promise.all([
      app.inject({
        method: 'PATCH',
        url: `/studios/${studioId}/printers/prn_c1/role`,
        headers,
        payload: { role: 'active_color' },
      }),
      app.inject({
        method: 'PATCH',
        url: `/studios/${studioId}/printers/prn_bw1/configuration`,
        headers,
        payload: { role: 'primary' },
      }),
      app.inject({
        method: 'PATCH',
        url: `/studios/${studioId}/printers/prn_bw2/role`,
        headers,
        payload: { role: 'active_bw' },
      }),
    ]);
    expect([r1.statusCode, r2.statusCode, r3.statusCode]).toEqual([200, 200, 200]);

    const listRes = await app.inject({
      method: 'GET',
      url: `/studios/${studioId}/printers`,
      headers,
    });
    expect(listRes.statusCode).toBe(200);
    const body = listRes.json();
    expect(body.allowance.registeredCount).toBe(3);
    expect(body.allowance.activeCount).toBe(3);
    expect(body.allowance.maxActivePrinters).toBeUndefined();
    expect(body.allowance.remainingActiveCapacity).toBeUndefined();
    expect(body.allowance.isLimitReached).toBe(false);
  });

  it('keeps Studio read/settings APIs consistent, non-enforcing, and DB-compatible for legacy quotas', async () => {
    const { app, db, studios, memberships, studioId, userId, cookie } = await seedStudioOwner();
    const headers = { cookie: `${cookie.name}=${cookie.value}` };
    const legacyStudioId = 'studio_legacy_quota_consistency';

    studios.push({
      id: legacyStudioId,
      slug: 'legacy-quota-studio',
      name: 'Legacy Quota Studio',
      status: 'active',
      settings: {
        currency: 'INR',
        maxActivePrinters: 2,
        autoApproveOrders: false,
      },
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    memberships.push({
      userId,
      studioId: legacyStudioId,
      role: 'studio_owner',
      status: 'active',
      createdAt: new Date(),
    });

    // Studio read responses omit stored legacy maxActivePrinters
    const [studioRes, operatorListRes] = await Promise.all([
      app.inject({ method: 'GET', url: `/studios/${legacyStudioId}`, headers }),
      app.inject({ method: 'GET', url: '/operator/studios', headers }),
    ]);
    expect(studioRes.statusCode).toBe(200);
    expect(operatorListRes.statusCode).toBe(200);
    expect(studioRes.json().studio.settings.maxActivePrinters).toBeUndefined();
    const listedLegacy = operatorListRes
      .json()
      .find((entry: { studio: { id: string } }) => entry.studio.id === legacyStudioId);
    expect(listedLegacy?.studio.settings.maxActivePrinters).toBeUndefined();

    // PATCH /studios/:id/settings ignores maxActivePrinters on both unbounded & legacy shops
    const unboundedNoop = await app.inject({
      method: 'PATCH',
      url: `/studios/${studioId}/settings`,
      headers,
      payload: { maxActivePrinters: 1 },
    });
    expect(unboundedNoop.statusCode).toBe(200);
    expect(unboundedNoop.json().settings.maxActivePrinters).toBeUndefined();
    const storedUnbounded = await db.collection('studios').findOne({ id: studioId });
    expect(storedUnbounded?.settings?.maxActivePrinters).toBeUndefined();

    // Mixed valid + legacy quota updates valid settings without overwriting stored legacy value
    const mixedUpdate = await app.inject({
      method: 'PATCH',
      url: `/studios/${legacyStudioId}/settings`,
      headers,
      payload: { maxActivePrinters: 1, autoApproveOrders: true },
    });
    expect(mixedUpdate.statusCode).toBe(200);
    expect(mixedUpdate.json().settings.autoApproveOrders).toBe(true);
    expect(mixedUpdate.json().settings.maxActivePrinters).toBeUndefined();
    const storedLegacy = await db.collection('studios').findOne({ id: legacyStudioId });
    expect(storedLegacy?.settings?.autoApproveOrders).toBe(true);
    expect(storedLegacy?.settings?.maxActivePrinters).toBe(2);

    // Operator can update printRates without admin lock restrictions
    const updatedRates = await app.inject({
      method: 'PATCH',
      url: `/studios/${legacyStudioId}/settings`,
      headers,
      payload: {
        printRates: { A4: { black_and_white: { singleSidedMinor: 200, doubleSidedMinor: 300 } } },
      },
    });
    expect(updatedRates.statusCode).toBe(200);
    expect(updatedRates.json().settings.printRates.A4.black_and_white.singleSidedMinor).toBe(200);

    await app.close();
  });
});
