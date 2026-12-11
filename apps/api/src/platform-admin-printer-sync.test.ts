import { describe, expect, it } from 'vitest';
import { seedPlatformEnvironment } from './platform-admin-test-helper.js';
import { signSessionToken } from './session-token.js';

describe('Platform Admin Printer Agent Sync & Storefront Integration', () => {
  it('preserves verified sizes/capabilities on agent sync and syncs storefront + order snapshots', async () => {
    const { app, db, login } = await seedPlatformEnvironment();
    const adminCookie = await login('superadmin@snapprint.in');
    const cookies = { [adminCookie.name]: adminCookie.value };
    const now = new Date();

    await db.collection('agent_devices').insertOne({
      deviceId: 'dev_sync_1',
      studioId: 'studio_one',
      deviceToken: 'dvt_sync_token_1',
      hostname: 'SHOP-PC',
      osPlatform: 'win32',
      agentVersion: '1.0.0',
      status: 'active',
      lastHeartbeatAt: now,
      createdAt: now,
    });
    await db
      .collection('studio_printers')
      .updateOne(
        { studioId: 'studio_one', id: 'printer_01' },
        { $set: { deviceId: 'dev_sync_1', role: 'active_bw' } }
      );

    const patchRes = await app.inject({
      method: 'PATCH',
      url: '/admin/studios/studio_one/printers/printer_01',
      cookies,
      payload: {
        isColorSupported: false,
        duplexSupport: 'supported',
        supportedPaperSizes: ['A4', 'A6'],
        supportedDuplexSizes: ['A4'],
        printRates: {
          A4: { black_and_white: { singleSidedMinor: 250, doubleSidedMinor: 400 } },
          A6: { black_and_white: { singleSidedMinor: 450, doubleSidedMinor: 800 } },
        },
      },
    });
    expect(patchRes.statusCode).toBe(200);

    const syncRes = await app.inject({
      method: 'POST',
      url: '/agent/sync-printers',
      headers: { 'x-device-token': 'dvt_sync_token_1' },
      payload: {
        timestamp: now.toISOString(),
        printers: [
          {
            printerId: 'printer_01',
            name: 'Brother HL-L2321D',
            driverName: 'Brother Generic',
            isColorSupported: true,
            supportedPaperSizes: ['A4'],
            duplexSupport: 'unknown',
            supportedDuplexSizes: [],
            status: 'online',
            isDefaultOsPrinter: true,
            lastSeenAt: now.toISOString(),
          },
        ],
      },
    });
    expect(syncRes.statusCode).toBe(200);

    const syncedPrn = await db
      .collection('studio_printers')
      .findOne({ studioId: 'studio_one', id: 'printer_01' });
    expect(syncedPrn?.supportedPaperSizes).toEqual(['A4', 'A6']);
    expect(syncedPrn?.isColorSupported).toBe(false);
    expect(syncedPrn?.duplexSupport).toBe('supported');

    const pubRes = await app.inject({ method: 'GET', url: '/public/studios/studio-one' });
    expect(pubRes.statusCode).toBe(200);
    const pubBody = JSON.parse(pubRes.payload);
    expect(pubBody.capabilities.supportedPaperSizes).toContain('A6');
    expect(pubBody.printRates.A6.black_and_white.singleSidedMinor).toBe(450);

    const sessionId = 'sess_admin_sync_12345678';
    await db.collection('qr_sessions').insertOne({
      sessionId,
      studioId: 'studio_one',
      status: 'active',
      createdAt: now,
      expiresAt: new Date(Date.now() + 3600000),
    });
    await db.collection('photo_assets').insertOne({
      assetId: 'asset_a6_test_12345678',
      studioId: 'studio_one',
      sessionId,
      originalFilename: 'card.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 500,
      pageCount: 2,
      storageKey: 'studios/studio_one/card.pdf',
      createdAt: now,
    });
    const token = signSessionToken(
      {
        sessionId,
        studioId: 'studio_one',
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
      },
      'test-session-secret-at-least-32-chars-long!'
    );

    const ordRes = await app.inject({
      method: 'POST',
      url: `/public/studios/studio-one/sessions/${sessionId}/orders`,
      headers: { authorization: `Bearer ${token}` },
      payload: {
        idempotencyKey: 'idem_a6_snapshot_01',
        customerName: 'Meera',
        customerPhone: '9876543210',
        items: [
          {
            assetId: 'asset_a6_test_12345678',
            paperSize: 'A6',
            colorMode: 'black_and_white',
            sides: 'single_sided',
            pageSelection: 'all',
            copies: 1,
          },
        ],
      },
    });
    expect(ordRes.statusCode).toBe(201);
    const createdOrd = JSON.parse(ordRes.payload);
    expect(createdOrd.items[0].paperSize).toBe('A6');
    expect(createdOrd.totalAmountMinor).toBe(900);

    const badRes = await app.inject({
      method: 'POST',
      url: `/public/studios/studio-one/sessions/${sessionId}/quote`,
      headers: { authorization: `Bearer ${token}` },
      payload: {
        items: [
          {
            assetId: 'asset_a6_test_12345678',
            paperSize: 'A3',
            colorMode: 'black_and_white',
            sides: 'single_sided',
            copies: 1,
          },
        ],
      },
    });
    expect(badRes.statusCode).toBe(422);

    await app.close();
  });
});
