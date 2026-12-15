import { describe, expect, it } from 'vitest';
import { hashPassword } from '@snapprint/domain/server';
import { createTestApp } from './auth-test-helper.js';

describe('Printer Configuration Routes (apps/api)', () => {
  async function seedStudioOwner() {
    const ctx = await createTestApp();
    const hash = await hashPassword('Password123!');
    const userId = 'user_cfg_owner';
    const studioId = 'studio_cfg_test';

    ctx.users.push({
      id: userId,
      email: 'owner@example.com',
      name: 'Owner',
      passwordHash: hash,
      status: 'active',
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    ctx.studios.push({
      id: studioId,
      slug: 'cfg-prints',
      name: 'Config Prints',
      status: 'active',
      settings: { currency: 'INR', maxActivePrinters: 10, autoApproveOrders: false },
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
      payload: { email: 'owner@example.com', password: 'Password123!' },
    });
    const cookie = loginRes.cookies[0];

    return { ...ctx, userId, studioId, cookie };
  }

  it('updates printer paper sizes and print rates independently per printer', async () => {
    const { app, studioId, cookie, db } = await seedStudioOwner();
    const now = new Date();

    await db.collection('studio_printers').insertMany([
      {
        id: 'prn_bw_only',
        studioId,
        name: 'HP LaserJet Pro',
        driverName: 'HP LaserJet',
        role: 'active_bw',
        isColorSupported: false,
        supportedPaperSizes: ['A4'],
        duplexSupport: 'supported',
        supportedDuplexSizes: ['A4'],
        status: 'online',
        isDefaultOsPrinter: false,
        lastSeenAt: now,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'prn_color_dup',
        studioId,
        name: 'Canon Color Laser',
        driverName: 'Canon LBP',
        role: 'active_color',
        isColorSupported: true,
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

    // Update BW printer rates
    const res1 = await app.inject({
      method: 'PATCH',
      url: `/studios/${studioId}/printers/prn_bw_only/configuration`,
      cookies: { [cookie.name]: cookie.value },
      payload: {
        supportedPaperSizes: ['A4', 'legal'],
        printRates: {
          A4: {
            black_and_white: { singleSidedMinor: 250, doubleSidedMinor: 400 },
          },
          legal: {
            black_and_white: { singleSidedMinor: 350, doubleSidedMinor: 550 },
          },
        },
      },
    });

    expect(res1.statusCode).toBe(200);
    const body1 = JSON.parse(res1.body);
    expect(body1.success).toBe(true);
    expect(body1.printer.supportedPaperSizes).toEqual(['A4', 'legal']);
    expect(body1.printer.printRates.A4.black_and_white.singleSidedMinor).toBe(250);

    // Verify Printer 2 was not altered
    const getRes = await app.inject({
      method: 'GET',
      url: `/studios/${studioId}/printers`,
      cookies: { [cookie.name]: cookie.value },
    });
    expect(getRes.statusCode).toBe(200);
    const listBody = JSON.parse(getRes.body);
    const p2 = listBody.printers.find((p: { id: string }) => p.id === 'prn_color_dup');
    expect(p2.supportedPaperSizes).toEqual(['A4', 'A3']);
    expect(p2.printRates).toBeUndefined();
  });

  it('rejects color pricing when printer does not support color', async () => {
    const { app, studioId, cookie, db } = await seedStudioOwner();
    const now = new Date();

    await db.collection('studio_printers').insertOne({
      id: 'prn_mono',
      studioId,
      name: 'Brother Mono',
      driverName: 'Brother',
      role: 'active_bw',
      isColorSupported: false,
      supportedPaperSizes: ['A4'],
      duplexSupport: 'unsupported',
      status: 'online',
      isDefaultOsPrinter: false,
      lastSeenAt: now,
      createdAt: now,
      updatedAt: now,
    });

    const res = await app.inject({
      method: 'PATCH',
      url: `/studios/${studioId}/printers/prn_mono/configuration`,
      cookies: { [cookie.name]: cookie.value },
      payload: {
        printRates: {
          A4: {
            black_and_white: { singleSidedMinor: 200, doubleSidedMinor: 300 },
            color: { singleSidedMinor: 1000, doubleSidedMinor: 1800 },
          },
        },
      },
    });

    expect(res.statusCode).toBe(400);
    const body = JSON.parse(res.body);
    expect(body.code).toBe('COLOR_NOT_SUPPORTED');
  });

  it('rejects duplex sizes when printer does not support duplex', async () => {
    const { app, studioId, cookie, db } = await seedStudioOwner();
    const now = new Date();

    await db.collection('studio_printers').insertOne({
      id: 'prn_simplex_only',
      studioId,
      name: 'Simplex InkJet',
      driverName: 'InkJet',
      role: 'active_color',
      isColorSupported: true,
      supportedPaperSizes: ['A4'],
      duplexSupport: 'unsupported',
      status: 'online',
      isDefaultOsPrinter: false,
      lastSeenAt: now,
      createdAt: now,
      updatedAt: now,
    });

    const res = await app.inject({
      method: 'PATCH',
      url: `/studios/${studioId}/printers/prn_simplex_only/configuration`,
      cookies: { [cookie.name]: cookie.value },
      payload: {
        supportedDuplexSizes: ['A4'],
      },
    });

    expect(res.statusCode).toBe(400);
    const body = JSON.parse(res.body);
    expect(body.code).toBe('DUPLEX_NOT_SUPPORTED');
  });
});
