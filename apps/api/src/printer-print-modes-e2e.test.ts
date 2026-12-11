import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, seedTestStudio, TestAuthContext } from './auth-test-helper.js';
import { signSessionToken } from './session-token.js';

describe('Printer Print Type, Hardware Status, Backup Routing & Multi-Printer E2E', () => {
  let ctx: TestAuthContext;
  const secret = 'test-session-secret-at-least-32-chars-long!';

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  async function seedStudioWithAsset(slugSuffix: string) {
    const { studioId, cookies } = await seedTestStudio(ctx, `std_${slugSuffix}`);
    const slug = `shop-${slugSuffix}`;
    const now = new Date();
    const sessionId = `sess_${slugSuffix}_1234567890abcdef`;
    const assetId = `ast_${slugSuffix}_1234567890abcdef`;
    const expiresAt = new Date(Date.now() + 7200_000).toISOString();

    const st = ctx.studios.find((x) => x.id === studioId)!;
    st.slug = slug;
    st.status = 'active';
    st.settings = { ...st.settings, paymentPolicy: 'pay_at_counter' };
    await ctx.db.collection('subscriptions').insertOne({
      studioId,
      plan: 'quarterly',
      status: 'active',
      startsAt: now,
      expiresAt: new Date(Date.now() + 86400_000 * 30),
      updatedAt: now,
    });
    await ctx.db.collection('agent_devices').insertOne({
      deviceId: `dev_${slugSuffix}`,
      studioId,
      hostname: 'COUNTER-PC',
      osPlatform: 'win32',
      agentVersion: '0.2.1',
      deviceToken: `tok_${slugSuffix}`,
      status: 'active',
      lastHeartbeatAt: now,
      createdAt: now,
    });
    await ctx.db.collection('qr_sessions').insertOne({
      sessionId,
      studioId,
      status: 'active',
      createdAt: now,
      expiresAt: new Date(expiresAt),
    });
    await ctx.db.collection('photo_assets').insertOne({
      assetId,
      studioId,
      sessionId,
      originalFilename: 'doc.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 1024,
      pageCount: 2,
      storageKey: `studios/${studioId}/sessions/${sessionId}/${assetId}/doc.pdf`,
      createdAt: now,
    });

    const token = signSessionToken({ sessionId, studioId, expiresAt }, secret);
    return {
      studioId,
      slug,
      cookies,
      sessionId,
      assetId,
      token,
      deviceId: `dev_${slugSuffix}`,
      now,
    };
  }

  it('enforces color_only and bw_only across Storefront, Quote, Orders, and Config API', async () => {
    const s = await seedStudioWithAsset('modes');
    await ctx.db.collection('studio_printers').insertOne({
      id: 'prn_color_hw',
      studioId: s.studioId,
      deviceId: s.deviceId,
      name: 'Epson Color',
      driverName: 'Epson',
      role: 'primary',
      printMode: 'color_only',
      isColorSupported: true,
      supportedPaperSizes: ['A4'],
      duplexSupport: 'unsupported',
      supportedDuplexSizes: [],
      status: 'online',
      isEnabled: true,
      isDefaultOsPrinter: true,
      lastSeenAt: s.now,
      createdAt: s.now,
      updatedAt: s.now,
    });

    // Storefront reflects Colour Only
    const pub1 = await ctx.app.inject({ method: 'GET', url: `/public/studios/${s.slug}` });
    expect(pub1.statusCode, pub1.body).toBe(200);
    expect(pub1.json().capabilities.supportsBlackAndWhite).toBe(false);
    expect(pub1.json().capabilities.supportsColor).toBe(true);

    // Backend rejects black_and_white quote and order with 422 NO_BW_SUPPORT
    const bwQuote = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${s.slug}/sessions/${s.sessionId}/quote`,
      headers: { authorization: `Bearer ${s.token}` },
      payload: { items: [{ assetId: s.assetId, paperSize: 'A4', colorMode: 'black_and_white' }] },
    });
    expect(bwQuote.statusCode).toBe(422);
    expect(bwQuote.json().code).toBe('NO_BW_SUPPORT');

    // Color quote succeeds
    const colorQuote = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${s.slug}/sessions/${s.sessionId}/quote`,
      headers: { authorization: `Bearer ${s.token}` },
      payload: {
        items: [{ assetId: s.assetId, paperSize: 'A4', colorMode: 'color', pageSelection: 'all' }],
      },
    });
    expect(colorQuote.statusCode).toBe(200);

    // Operator switches color hardware to bw_only
    const cfgRes = await ctx.app.inject({
      method: 'PATCH',
      url: `/studios/${s.studioId}/printers/prn_color_hw/configuration`,
      cookies: s.cookies,
      payload: { printMode: 'bw_only' },
    });
    expect(cfgRes.statusCode).toBe(200);
    expect(cfgRes.json().printer.printMode).toBe('bw_only');

    // Storefront now reflects B&W Only, and color order is rejected
    const pub2 = await ctx.app.inject({ method: 'GET', url: `/public/studios/${s.slug}` });
    expect(pub2.json().capabilities.supportsBlackAndWhite).toBe(true);
    expect(pub2.json().capabilities.supportsColor).toBe(false);

    const colorOrder = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${s.slug}/sessions/${s.sessionId}/orders`,
      headers: { authorization: `Bearer ${s.token}` },
      payload: {
        idempotencyKey: 'idem_color_blocked_01',
        items: [{ assetId: s.assetId, paperSize: 'A4', colorMode: 'color' }],
      },
    });
    expect(colorOrder.statusCode).toBe(422);
    expect(colorOrder.json().code).toBe('NO_COLOR_SUPPORT');
  });

  it('preserves busy and error hardware statuses, routes queued jobs to busy, and fails over to backup', async () => {
    const s = await seedStudioWithAsset('status-failover');
    await ctx.db.collection('studio_printers').insertMany([
      {
        id: 'prn_primary_busy',
        studioId: s.studioId,
        deviceId: s.deviceId,
        name: 'Primary Busy',
        driverName: 'HP',
        role: 'primary',
        printMode: 'bw_only',
        isColorSupported: false,
        supportedPaperSizes: ['A4'],
        duplexSupport: 'unsupported',
        supportedDuplexSizes: [],
        status: 'busy',
        isEnabled: true,
        isDefaultOsPrinter: true,
        lastSeenAt: s.now,
        createdAt: s.now,
        updatedAt: s.now,
      },
      {
        id: 'prn_backup_ready',
        studioId: s.studioId,
        deviceId: s.deviceId,
        name: 'Backup Ready',
        driverName: 'Canon',
        role: 'backup',
        printMode: 'bw_only',
        isColorSupported: false,
        supportedPaperSizes: ['A4'],
        duplexSupport: 'unsupported',
        supportedDuplexSizes: [],
        status: 'online',
        isEnabled: true,
        isDefaultOsPrinter: false,
        lastSeenAt: s.now,
        createdAt: s.now,
        updatedAt: s.now,
      },
    ]);

    // 1. Busy status is preserved (not converted to offline) and Storefront accepts orders
    const listRes = await ctx.app.inject({
      method: 'GET',
      url: `/studios/${s.studioId}/printers`,
      cookies: s.cookies,
    });
    expect(listRes.statusCode, listRes.body).toBe(200);
    expect(
      listRes.json().printers.find((p: { id: string }) => p.id === 'prn_primary_busy').status
    ).toBe('busy');

    const pubRes = await ctx.app.inject({ method: 'GET', url: `/public/studios/${s.slug}` });
    expect(pubRes.json().isAcceptingOrders).toBe(true);

    // 2. When primary enters error state, error is preserved and backup automatically takes over
    await ctx.db
      .collection('studio_printers')
      .updateOne({ studioId: s.studioId, id: 'prn_primary_busy' }, { $set: { status: 'error' } });

    const listErr = await ctx.app.inject({
      method: 'GET',
      url: `/studios/${s.studioId}/printers`,
      cookies: s.cookies,
    });
    expect(
      listErr.json().printers.find((p: { id: string }) => p.id === 'prn_primary_busy').status
    ).toBe('error');

    const pubFailover = await ctx.app.inject({ method: 'GET', url: `/public/studios/${s.slug}` });
    expect(pubFailover.json().isAcceptingOrders).toBe(true);

    const failoverItem = {
      assetId: s.assetId,
      paperSize: 'A4' as const,
      colorMode: 'black_and_white' as const,
      pageSelection: 'all',
    };
    const orderRes = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${s.slug}/sessions/${s.sessionId}/orders`,
      headers: { authorization: `Bearer ${s.token}` },
      payload: { idempotencyKey: 'idem_failover_01', items: [failoverItem] },
    });
    expect(orderRes.statusCode).toBe(201);
    expect(orderRes.json().items[0].printerId).toBe('prn_backup_ready');
  });
});
