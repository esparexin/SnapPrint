import { describe, expect, it } from 'vitest';
import {
  CURRENT_PRIVACY_POLICY_VERSION,
  CURRENT_TERMS_VERSION,
  OTP_LENGTH,
} from '@snapprint/contracts';
import { createTestApp } from './auth-test-helper.js';
import { signSessionToken } from './session-token.js';

describe('Printer Configuration & Sync Persistence E2E (PR 1)', () => {
  it('newly registered user creates shop, adds monochrome printer, saves standard/custom sizes, survives 30s syncs, and routes storefront orders', async () => {
    const ctx = await createTestApp();
    const { app, db, emailService } = ctx;
    const regPayload = {
      name: 'New Owner',
      email: 'newowner@printshop.in',
      phone: '+919876543210',
      termsAccepted: true,
      privacyPolicyAccepted: true,
      termsVersion: CURRENT_TERMS_VERSION,
      privacyVersion: CURRENT_PRIVACY_POLICY_VERSION,
    };
    await app.inject({ method: 'POST', url: '/auth/register', payload: regPayload });
    const otp = emailService
      .getLastEmailFor('newowner@printshop.in')
      ?.text.match(new RegExp(`\\b\\d{${OTP_LENGTH}}\\b`))?.[0];
    const verifyRes = await app.inject({
      method: 'POST',
      url: '/auth/register/verify',
      payload: { email: 'newowner@printshop.in', code: otp },
    });
    expect(verifyRes.statusCode).toBe(201);
    const cookie = `${verifyRes.cookies[0]!.name}=${verifyRes.cookies[0]!.value}`;

    const createStudioRes = await app.inject({
      method: 'POST',
      url: '/studios',
      headers: { cookie },
      payload: {
        name: 'Fresh Prints',
        slug: 'fresh-prints',
        location: { city: 'Pune' },
        capabilities: { supportedPaperSizes: ['A4', 'A3', 'legal'] },
      },
    });
    expect(createStudioRes.statusCode).toBe(201);
    const studioId = createStudioRes.json().id as string;
    await app.inject({
      method: 'POST',
      url: `/studios/${studioId}/activate`,
      headers: { cookie },
      payload: { confirmReady: true },
    });
    await db.collection('subscriptions').insertOne({
      studioId,
      plan: 'monthly',
      status: 'active',
      startsAt: new Date(),
      expiresAt: new Date(Date.now() + 86_400_000),
      updatedAt: new Date(),
    });

    const sizesRes = await app.inject({
      method: 'GET',
      url: `/studios/${studioId}/paper-sizes`,
      headers: { cookie },
    });
    expect(sizesRes.statusCode).toBe(200);
    expect(sizesRes.json().enabledSizes).toEqual(['A4', 'A3', 'legal']);

    const keyRes = await app.inject({
      method: 'POST',
      url: `/studios/${studioId}/agent/pairing-keys`,
      headers: { cookie },
    });
    const enrollRes = await app.inject({
      method: 'POST',
      url: '/agent/enroll',
      payload: {
        pairingCode: keyRes.json().code,
        agentVersion: '0.2.6',
        hostname: 'NEW-SHOP-PC',
        osPlatform: 'win32',
      },
    });
    const deviceToken = enrollRes.json().deviceToken as string;

    const discoveredPrinter = {
      printerId: 'hp_laserjet_1020',
      name: 'HP LaserJet 1020',
      driverName: 'HP 1020',
      isColorSupported: false,
      supportedPaperSizes: ['A4'],
      duplexSupport: 'supported' as const,
      status: 'online' as const,
      isDefaultOsPrinter: true,
      lastSeenAt: new Date().toISOString(),
    };
    const regPrn = await app.inject({
      method: 'POST',
      url: '/agent/printers/register',
      headers: { 'x-device-token': deviceToken },
      payload: { printers: [discoveredPrinter] },
    });
    expect(regPrn.statusCode).toBe(200);

    const cpsPayload = {
      printerId: 'hp_laserjet_1020',
      name: '12x18 Poster',
      width: 12,
      height: 18,
      unit: 'in',
    };
    const cpsRes = await app.inject({
      method: 'POST',
      url: `/studios/${studioId}/paper-sizes`,
      headers: { cookie },
      payload: cpsPayload,
    });
    expect(cpsRes.statusCode).toBe(201);
    const cpsId = cpsRes.json().id as string;
    const cpsRetry = await app.inject({
      method: 'POST',
      url: `/studios/${studioId}/paper-sizes`,
      headers: { cookie },
      payload: { ...cpsPayload, name: ' 12x18 poster ' },
    });
    expect(cpsRetry.statusCode).toBe(201);
    expect(cpsRetry.json().id).toBe(cpsId);
    expect(await db.collection('studio_paper_sizes').countDocuments({ studioId })).toBe(1);

    const cfgRes = await app.inject({
      method: 'PATCH',
      url: `/studios/${studioId}/printers/hp_laserjet_1020/configuration`,
      headers: { cookie },
      payload: {
        supportedPaperSizes: ['A4', 'A3', '4x6', cpsId],
        supportedDuplexSizes: ['A4', 'A3'],
        printRates: {
          A4: { black_and_white: { singleSidedMinor: 250, doubleSidedMinor: 400 } },
          A3: { black_and_white: { singleSidedMinor: 600, doubleSidedMinor: 1000 } },
          [cpsId]: { black_and_white: { singleSidedMinor: 2000, doubleSidedMinor: 3500 } },
        },
      },
    });
    expect(cfgRes.statusCode).toBe(200);
    expect(cfgRes.json().printer.supportedPaperSizes).toEqual(['A4', 'A3', '4x6', cpsId]);

    for (let i = 0; i < 3; i++) {
      const syncRes = await app.inject({
        method: 'POST',
        url: '/agent/sync-printers',
        headers: { 'x-device-token': deviceToken },
        payload: {
          syncMode: 'status_only',
          timestamp: new Date().toISOString(),
          printers: [{ ...discoveredPrinter, lastSeenAt: new Date().toISOString() }],
        },
      });
      expect(syncRes.statusCode).toBe(200);
    }
    await app.inject({
      method: 'POST',
      url: '/agent/printers/register',
      headers: { 'x-device-token': deviceToken },
      payload: { printers: [discoveredPrinter] },
    });

    const listAfterSync = await app.inject({
      method: 'GET',
      url: `/studios/${studioId}/printers`,
      headers: { cookie },
    });
    const prn = listAfterSync.json().printers[0];
    expect(prn.supportedPaperSizes).toEqual(['A4', 'A3', '4x6', cpsId]);
    expect(prn.supportedDuplexSizes).toEqual(['A4', 'A3']);

    const pubRes = await app.inject({ method: 'GET', url: '/public/studios/fresh-prints' });
    expect(pubRes.statusCode).toBe(200);
    expect(pubRes.json().capabilities.supportedPaperSizes).toEqual(['A4', 'A3', '4x6', cpsId]);
    expect(pubRes.json().printRates.A3.black_and_white.singleSidedMinor).toBe(600);

    const sessionId = 'sess_fresh_prints_123456';
    await db.collection('qr_sessions').insertOne({
      sessionId,
      studioId,
      status: 'active',
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 3_600_000),
    });
    await db.collection('photo_assets').insertOne({
      assetId: 'asset_a3_fresh_123456',
      studioId,
      sessionId,
      originalFilename: 'plan.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 1024,
      pageCount: 2,
      storageKey: `studios/${studioId}/plan.pdf`,
      createdAt: new Date(),
    });
    const sessionToken = signSessionToken(
      { sessionId, studioId, expiresAt: new Date(Date.now() + 3_600_000).toISOString() },
      'test-session-secret-at-least-32-chars-long!'
    );
    const ordRes = await app.inject({
      method: 'POST',
      url: `/public/studios/fresh-prints/sessions/${sessionId}/orders`,
      headers: { authorization: `Bearer ${sessionToken}` },
      payload: {
        idempotencyKey: 'idem_fresh_a3_001',
        customerName: 'Asha',
        customerPhone: '9876543210',
        items: [
          {
            assetId: 'asset_a3_fresh_123456',
            paperSize: 'A3',
            colorMode: 'black_and_white',
            sides: 'double_sided',
            pageSelection: 'all',
            copies: 1,
          },
        ],
      },
    });
    expect(ordRes.statusCode).toBe(201);
    const orderId = ordRes.json().orderId as string;

    const payRes = await app.inject({
      method: 'POST',
      url: `/studios/${studioId}/orders/${orderId}/payments/counter`,
      headers: { cookie },
      payload: { amountMinor: 1000, method: 'counter_cash' },
    });
    expect(payRes.statusCode).toBe(200);

    const jobsRes = await app.inject({
      method: 'GET',
      url: '/agent/jobs/pending?waitMs=0',
      headers: { 'x-device-token': deviceToken },
    });
    expect(jobsRes.statusCode).toBe(200);
    expect(jobsRes.json().jobs).toHaveLength(1);
    expect(jobsRes.json().jobs[0].paperSize).toBe('A3');
    await app.close();
  });
});
