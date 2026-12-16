import { describe, expect, it } from 'vitest';
import { createTestApp, seedTestStudio } from './auth-test-helper.js';
import { signSessionToken } from './session-token.js';

const STUDIO_ID = 'std_dec';
const SLUG = 'std-dec-slug';
const SESSION_ID = 'sess_dec_1234567890';
const PDF_ID = 'asset_dec_pdf_12345';
const IMG_ID = 'asset_dec_img_12345';
const SECRET = 'test-session-secret-at-least-32-chars-long!';

async function setup() {
  const ctx = await createTestApp();
  const { cookies } = await seedTestStudio(ctx, STUDIO_ID);
  const [now, future] = [new Date(), new Date(Date.now() + 86400_000 * 30)];
  Object.assign(ctx.studios[0]!.settings, {
    onlinePaymentEnabled: true,
    counterPaymentEnabled: true,
    razorpayKeyId: 'rzp_test_dec_123',
    razorpayKeySecret: 'rzp_sec_dec_secret',
    isRazorpayConfirmed: true,
  });
  ctx.qrSessions.push({
    sessionId: SESSION_ID,
    studioId: STUDIO_ID,
    status: 'active',
    createdAt: now,
    expiresAt: future,
  });
  const ins = (col: string, doc: Record<string, unknown>) => ctx.db.collection(col).insertOne(doc);
  await Promise.all([
    ins('subscriptions', {
      studioId: STUDIO_ID,
      plan: 'quarterly',
      status: 'active',
      startsAt: now,
      expiresAt: future,
      updatedAt: now,
    }),
    ins('agent_devices', {
      deviceId: 'dev_dec_1',
      studioId: STUDIO_ID,
      hostname: 'POS-DEC',
      osPlatform: 'win32',
      agentVersion: '1.0.0',
      deviceToken: 'dvt_dec_1',
      status: 'active',
      lastHeartbeatAt: now,
      createdAt: now,
    }),
    ctx.db.collection('studio_printers').insertOne({
      id: 'prn_dec_1',
      studioId: STUDIO_ID,
      name: 'Color MFP',
      driverName: 'MFP',
      role: 'primary',
      isEnabled: true,
      isColorSupported: true,
      printMode: 'both',
      supportedPaperSizes: ['A4', 'cps_post_dec'],
      duplexSupport: 'supported',
      supportedDuplexSizes: ['A4'],
      capabilityProvenance: 'driver_query',
      status: 'online',
      isDefaultOsPrinter: true,
      lastSeenAt: now,
      createdAt: now,
      updatedAt: now,
    }),
    ctx.db.collection('custom_paper_sizes').insertOne({
      id: 'cps_post_dec',
      studioId: STUDIO_ID,
      printerId: 'prn_dec_1',
      name: 'Custom Photo',
      width: 6,
      height: 8,
      unit: 'in',
      isEnabled: true,
      createdAt: now,
      updatedAt: now,
    }),
    ctx.db.collection('photo_assets').insertMany([
      {
        assetId: PDF_ID,
        studioId: STUDIO_ID,
        sessionId: SESSION_ID,
        originalFilename: 'doc.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: 2048,
        pageCount: 6,
        storageKey: `studios/${STUDIO_ID}/sessions/${SESSION_ID}/${PDF_ID}/doc.pdf`,
        createdAt: now,
      },
      {
        assetId: IMG_ID,
        studioId: STUDIO_ID,
        sessionId: SESSION_ID,
        originalFilename: 'pic.png',
        mimeType: 'image/png',
        fileSizeBytes: 1024,
        widthPx: 1200,
        heightPx: 1800,
        storageKey: `studios/${STUDIO_ID}/sessions/${SESSION_ID}/${IMG_ID}/pic.png`,
        createdAt: now,
      },
    ]),
  ]);
  const token = signSessionToken(
    { sessionId: SESSION_ID, studioId: STUDIO_ID, expiresAt: future.toISOString() },
    SECRET
  );
  const hdr = { 'x-studio-id': STUDIO_ID };
  const pubPost = (path: string, payload: Record<string, unknown>) =>
    ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${SLUG}${path}`,
      headers: { authorization: `Bearer ${token}`, 'x-session-token': token },
      payload,
    });
  const opReq = (method: 'PATCH' | 'POST', path: string, payload: Record<string, unknown>) =>
    ctx.app.inject({ method, url: `/studios/${STUDIO_ID}${path}`, cookies, headers: hdr, payload });
  return { ctx, pubPost, opReq };
}

describe('Decimal Pricing E2E (Settings -> Storefront -> Quote -> Order -> Payment -> Dispatch)', () => {
  it('validates rates and preserves exact paise totals for cash and online payments', async () => {
    const { ctx, pubPost, opReq } = await setup();
    const patchCfg = (printRates: unknown) =>
      opReq('PATCH', '/printers/prn_dec_1/configuration', {
        supportedPaperSizes: ['A4', 'cps_post_dec'],
        printRates,
      });

    expect(
      (
        await patchCfg({
          A4: { black_and_white: { singleSidedMinor: -100, doubleSidedMinor: 120 } },
        })
      ).statusCode
    ).toBe(400);
    expect(
      (
        await patchCfg({
          A4: { black_and_white: { singleSidedMinor: 255.5, doubleSidedMinor: 300 } },
        })
      ).statusCode
    ).toBe(400);

    const rates = {
      A4: {
        black_and_white: { singleSidedMinor: 50, doubleSidedMinor: 120 },
        color: { singleSidedMinor: 250, doubleSidedMinor: 450 },
      },
      cps_post_dec: { color: { singleSidedMinor: 120, doubleSidedMinor: 240 } },
    };
    expect((await patchCfg(rates)).statusCode).toBe(200);
    expect((await opReq('PATCH', '/settings', { printRates: rates })).statusCode).toBe(200);

    const pub = (await ctx.app.inject({ method: 'GET', url: `/public/studios/${SLUG}` })).json();
    expect(pub.printRates.A4.black_and_white).toEqual({
      singleSidedMinor: 50,
      doubleSidedMinor: 120,
    });
    expect(pub.printRates.A4.color).toEqual({ singleSidedMinor: 250, doubleSidedMinor: 450 });

    const items = [
      {
        assetId: PDF_ID,
        paperSize: 'A4',
        colorMode: 'black_and_white',
        sides: 'double_sided',
        pageSelection: '1-3',
        copies: 2,
      },
      {
        assetId: IMG_ID,
        paperSize: 'cps_post_dec',
        colorMode: 'color',
        sides: 'single_sided',
        pageSelection: 'all',
        copies: 1,
      },
    ];
    const quoteRes = await pubPost(`/sessions/${SESSION_ID}/quote`, { items });
    expect(quoteRes.statusCode).toBe(200);
    expect(quoteRes.json().totalAmountMinor).toBe(460);

    const o1 = (
      await pubPost(`/sessions/${SESSION_ID}/orders`, {
        idempotencyKey: 'idem_dec_cash_1',
        customerName: 'Ravi',
        customerPhone: '9876543210',
        items,
      })
    ).json();
    expect(o1.totalAmountMinor).toBe(460);

    const cashRes = await opReq('POST', `/orders/${o1.orderId}/payments/counter`, {
      method: 'counter_cash',
      amountMinor: 460,
    });
    expect(cashRes.statusCode).toBe(200);
    expect(cashRes.json().order.paymentStatus).toBe('PAID');
    expect(
      await ctx.db.collection('print_jobs').find({ orderId: o1.orderId }).toArray()
    ).toHaveLength(2);

    const o2 = (
      await pubPost(`/sessions/${SESSION_ID}/orders`, {
        idempotencyKey: 'idem_dec_online_1',
        customerName: 'Meera',
        customerPhone: '9876543211',
        items: [
          {
            assetId: IMG_ID,
            paperSize: 'A4',
            colorMode: 'color',
            sides: 'single_sided',
            pageSelection: 'all',
            copies: 2,
          },
        ],
      })
    ).json();
    expect(o2.totalAmountMinor).toBe(500);
    const init = (
      await pubPost(`/orders/${o2.orderId}/pay/initiate`, {
        orderId: o2.orderId,
        method: 'razorpay',
      })
    ).json();
    const verify = await pubPost(`/orders/${o2.orderId}/pay/verify`, {
      paymentId: init.paymentId,
      gatewayOrderId: init.gatewayOrderId,
      gatewayPaymentId: 'pay_dec_mock_1',
      gatewaySignature: 'mock_valid_signature',
    });
    expect(verify.statusCode).toBe(200);
    expect(verify.json().status).toBe('SUCCEEDED');
    expect(
      await ctx.db.collection('print_jobs').find({ orderId: o2.orderId }).toArray()
    ).toHaveLength(1);
  });
});
