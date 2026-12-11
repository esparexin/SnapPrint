import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, seedTestStudio, TestAuthContext } from './auth-test-helper.js';
import { signSessionToken } from './session-token.js';

describe('Multi-Printer Capability Matrix, Pricing & Custom Paper Meta E2E', () => {
  let ctx: TestAuthContext;
  const secret = 'test-session-secret-at-least-32-chars-long!';

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  it('aligns multi-printer rates with routing and attaches custom paperSizeMeta on dispatch', async () => {
    const { studioId, cookies } = await seedTestStudio(ctx, 'std_multi_cps');
    const slug = 'shop-multi-cps';
    const now = new Date();
    const sessionId = 'sess_multi_cps_1234567890abcdef';
    const assetId = 'ast_multi_cps_1234567890abcdef';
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
      deviceId: 'dev_multi_cps',
      studioId,
      hostname: 'COUNTER-PC',
      osPlatform: 'win32',
      agentVersion: '0.2.1',
      deviceToken: 'tok_multi_cps',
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
    await ctx.db.collection('studio_paper_sizes').insertOne({
      id: 'cps_poster_12x18',
      studioId,
      printerId: 'prn_color_a3',
      name: '12x18 Poster',
      width: 12,
      height: 18,
      unit: 'in',
      isEnabled: true,
      createdAt: now,
      updatedAt: now,
    });
    await ctx.db.collection('studio_printers').insertMany([
      {
        id: 'prn_bw_a4',
        studioId,
        deviceId: 'dev_multi_cps',
        name: 'BW A4',
        driverName: 'HP',
        role: 'primary',
        printMode: 'bw_only',
        isColorSupported: false,
        supportedPaperSizes: ['A4'],
        duplexSupport: 'unsupported',
        supportedDuplexSizes: [],
        status: 'online',
        isEnabled: true,
        isDefaultOsPrinter: true,
        printRates: { A4: { black_and_white: { singleSidedMinor: 150, doubleSidedMinor: 300 } } },
        lastSeenAt: now,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'prn_color_a3',
        studioId,
        deviceId: 'dev_multi_cps',
        name: 'Color Poster',
        driverName: 'Epson',
        role: 'primary',
        printMode: 'color_only',
        isColorSupported: true,
        supportedPaperSizes: ['cps_poster_12x18'],
        duplexSupport: 'unsupported',
        supportedDuplexSizes: [],
        status: 'online',
        isEnabled: true,
        isDefaultOsPrinter: false,
        printRates: {
          cps_poster_12x18: { color: { singleSidedMinor: 5000, doubleSidedMinor: 10000 } },
        },
        lastSeenAt: now,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    const pub = await ctx.app.inject({ method: 'GET', url: `/public/studios/${slug}` });
    expect(pub.statusCode, pub.body).toBe(200);
    expect(pub.json().printRates.A4.black_and_white.singleSidedMinor).toBe(150);
    expect(pub.json().printRates.cps_poster_12x18.color.singleSidedMinor).toBe(5000);
    expect(pub.json().capabilities.paperSizeCapabilities.cps_poster_12x18).toEqual({
      supportsBw: false,
      supportsColor: true,
      supportsDuplex: false,
      supportsBwDuplex: false,
      supportsColorDuplex: false,
    });

    const token = signSessionToken({ sessionId, studioId, expiresAt }, secret);
    const ordRes = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${slug}/sessions/${sessionId}/orders`,
      headers: { authorization: `Bearer ${token}` },
      payload: {
        idempotencyKey: 'idem_cps_dispatch_01',
        items: [
          { assetId, paperSize: 'cps_poster_12x18', colorMode: 'color', pageSelection: 'all' },
        ],
      },
    });
    expect(ordRes.statusCode, ordRes.body).toBe(201);
    const orderId = ordRes.json().orderId;

    const payRes = await ctx.app.inject({
      method: 'POST',
      url: `/studios/${studioId}/orders/${orderId}/payments/counter`,
      cookies,
      payload: { method: 'counter_cash', amountMinor: ordRes.json().totalAmountMinor },
    });
    expect(payRes.statusCode, payRes.body).toBe(200);

    const jobsRes = await ctx.app.inject({
      method: 'GET',
      url: '/agent/jobs/pending',
      headers: { 'x-device-token': 'tok_multi_cps' },
    });
    expect(jobsRes.statusCode, jobsRes.body).toBe(200);
    expect(jobsRes.json().jobs[0].paperSizeMeta).toEqual({
      name: '12x18 Poster',
      widthMm: 304.8,
      heightMm: 457.2,
    });
  });
});
