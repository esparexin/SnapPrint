import { describe, expect, it } from 'vitest';
import { createTestApp, seedTestStudio } from './auth-test-helper.js';
import { signSessionToken } from './session-token.js';

const TEST_SECRET = 'test-session-secret-at-least-32-chars-long!';

async function seedActiveStorefront(
  ctx: Awaited<ReturnType<typeof createTestApp>>,
  studioId: string,
  slug: string
) {
  const now = new Date();
  const sessionId = `sess_${studioId}_0001`;
  const expiresAt = new Date(Date.now() + 7200_000).toISOString();
  await ctx.db.collection('subscriptions').insertOne({
    studioId,
    plan: 'quarterly',
    status: 'active',
    startsAt: now,
    expiresAt: new Date(Date.now() + 86400_000 * 30),
    updatedAt: now,
  });
  await ctx.db.collection('agent_devices').insertOne({
    deviceId: `dev_${studioId}`,
    studioId,
    hostname: 'POS',
    osPlatform: 'win32',
    agentVersion: '0.3.0',
    deviceToken: `dvt_${studioId}`,
    status: 'active',
    lastHeartbeatAt: now,
    createdAt: now,
  });
  ctx.qrSessions.push({
    sessionId,
    studioId,
    status: 'active',
    createdAt: now,
    expiresAt: new Date(expiresAt),
  });
  const token = signSessionToken({ sessionId, studioId, expiresAt }, TEST_SECRET);
  return { sessionId, token, slug, now };
}

describe('API: First Print Pricing Lifecycle, Quote/Order Parity & Admin Protection', () => {
  it('configures, updates, clears, quotes, submits immutable order, and verifies payment amount', async () => {
    const ctx = await createTestApp();
    const { studioId, cookies } = await seedTestStudio(ctx, 'std_first_print_1');
    const slug = 'std-first-print-1-slug';
    const { sessionId, token, now } = await seedActiveStorefront(ctx, studioId, slug);

    await ctx.db.collection('studio_printers').insertOne({
      id: 'prn_fp_1',
      studioId,
      deviceId: `dev_${studioId}`,
      name: 'HP Laser',
      driverName: 'HP',
      role: 'primary',
      isColorSupported: false,
      printMode: 'bw_only',
      supportedPaperSizes: ['A4'],
      duplexSupport: 'supported',
      supportedDuplexSizes: ['A4'],
      capabilityProvenance: 'driver_query',
      status: 'online',
      isDefaultOsPrinter: true,
      isEnabled: true,
      lastSeenAt: now,
      createdAt: now,
      updatedAt: now,
    });

    const patchPrinter = (payload: Record<string, unknown>) =>
      ctx.app.inject({
        method: 'PATCH',
        url: `/studios/${studioId}/printers/prn_fp_1/configuration`,
        cookies,
        payload,
      });

    const invalidRes = await patchPrinter({
      printRates: {
        A4: {
          black_and_white: {
            singleSidedMinor: 200,
            doubleSidedMinor: 400,
            firstPrintSingleSidedMinor: 100,
          },
        },
      },
    });
    expect(invalidRes.statusCode).toBe(400);

    const saveRes = await patchPrinter({
      printRates: {
        A4: {
          black_and_white: {
            singleSidedMinor: 200,
            doubleSidedMinor: 400,
            firstPrintSingleSidedMinor: 500,
            firstPrintDoubleSidedMinor: 800,
          },
        },
      },
    });
    expect(saveRes.statusCode).toBe(200);

    const pubRes = await ctx.app.inject({ method: 'GET', url: `/public/studios/${slug}` });
    expect(pubRes.statusCode).toBe(200);
    expect(pubRes.json().printRates.A4.black_and_white).toEqual({
      singleSidedMinor: 200,
      doubleSidedMinor: 400,
      firstPrintSingleSidedMinor: 500,
      firstPrintDoubleSidedMinor: 800,
    });

    const docA = 'asset_fp_doc_a_12345678';
    const docB = 'asset_fp_doc_b_12345678';
    const docDuplex = 'asset_fp_doc_dup_123456';
    for (const [assetId, pageCount, name] of [
      [docA, 2, 'a.pdf'],
      [docB, 3, 'b.pdf'],
      [docDuplex, 5, 'duplex.pdf'],
    ] as const) {
      await ctx.db.collection('photo_assets').insertOne({
        assetId,
        studioId,
        sessionId,
        originalFilename: name,
        mimeType: 'application/pdf',
        fileSizeBytes: 1024,
        pageCount,
        storageKey: `studios/${studioId}/sessions/${sessionId}/${assetId}/${name}`,
        createdAt: now,
      });
    }

    const postQuote = (items: Array<Record<string, unknown>>) =>
      ctx.app.inject({
        method: 'POST',
        url: `/public/studios/${slug}/sessions/${sessionId}/quote`,
        headers: { authorization: `Bearer ${token}` },
        payload: { items },
      });

    const sameCategoryItems = [
      {
        assetId: docA,
        paperSize: 'A4',
        colorMode: 'black_and_white',
        sides: 'single_sided',
        copies: 1,
        pageSelection: 'all',
      },
      {
        assetId: docB,
        paperSize: 'A4',
        colorMode: 'black_and_white',
        sides: 'single_sided',
        copies: 1,
        pageSelection: 'all',
      },
    ];
    const quoteRes = await postQuote(sameCategoryItems);
    expect(quoteRes.statusCode).toBe(200);
    const quoteBody = quoteRes.json();
    expect(quoteBody.totalAmountMinor).toBe(1300);
    expect(quoteBody.items[0].subtotalMinor).toBe(700);
    expect(quoteBody.items[1].subtotalMinor).toBe(600);
    expect(quoteBody.pricingBreakdown).toHaveLength(1);

    const orderRes = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${slug}/sessions/${sessionId}/orders`,
      headers: { authorization: `Bearer ${token}` },
      payload: { idempotencyKey: 'idem_fp_order_0001', items: sameCategoryItems },
    });
    expect(orderRes.statusCode).toBe(201);
    const orderBody = orderRes.json();
    expect(orderBody.totalAmountMinor).toBe(1300);
    expect(orderBody.pricingBreakdown).toEqual(quoteBody.pricingBreakdown);

    const dupQuote = await postQuote([
      {
        assetId: docDuplex,
        paperSize: 'A4',
        colorMode: 'black_and_white',
        sides: 'double_sided',
        copies: 1,
        pageSelection: 'all',
      },
    ]);
    expect(dupQuote.statusCode).toBe(200);
    expect(dupQuote.json().totalAmountMinor).toBe(1700);
    expect(dupQuote.json().totalSheets).toBe(3);

    const clearRes = await patchPrinter({
      printRates: { A4: { black_and_white: { singleSidedMinor: 200, doubleSidedMinor: 400 } } },
      clearFirstPrintPrices: [
        { paperSize: 'A4', colorMode: 'black_and_white', side: 'single_sided' },
        { paperSize: 'A4', colorMode: 'black_and_white', side: 'double_sided' },
      ],
    });
    expect(clearRes.statusCode).toBe(200);
    expect(clearRes.json().printer.printRates.A4.black_and_white).toEqual({
      singleSidedMinor: 200,
      doubleSidedMinor: 400,
    });

    const fetchedOrder = await ctx.app.inject({
      method: 'GET',
      url: `/public/studios/${slug}/sessions/${sessionId}/orders/${orderBody.orderId}`,
      headers: { authorization: `Bearer ${token}` },
    });
    expect(fetchedOrder.statusCode).toBe(200);
    expect(fetchedOrder.json().totalAmountMinor).toBe(1300);

    const afterClearQuote = await postQuote(sameCategoryItems);
    expect(afterClearQuote.statusCode).toBe(200);
    expect(afterClearQuote.json().totalAmountMinor).toBe(1000);
    expect(afterClearQuote.json().pricingBreakdown).toBeUndefined();
    await ctx.app.close();
  });
});
