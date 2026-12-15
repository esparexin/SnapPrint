import { describe, expect, it } from 'vitest';
import { createTestApp, seedTestStudio } from './auth-test-helper.js';
import { signSessionToken } from './session-token.js';

const TEST_SECRET = 'test-session-secret-at-least-32-chars-long!';

async function seedShopWithDevices(studioId: string) {
  const ctx = await createTestApp();
  const { cookies } = await seedTestStudio(ctx, studioId);
  const slug = `${studioId.replace(/_/g, '-')}-slug`;
  const now = new Date();
  const sessionId = `sess_${studioId}_e2e`;
  const expiresAt = new Date(Date.now() + 7200_000).toISOString();

  await ctx.db.collection('subscriptions').insertOne({
    studioId,
    plan: 'quarterly',
    status: 'active',
    startsAt: now,
    expiresAt: new Date(Date.now() + 86400_000 * 30),
    updatedAt: now,
  });
  await ctx.db.collection('agent_devices').insertMany(
    [
      { id: `dev_leg_${studioId}`, host: 'Legacy', ver: '0.2.6' },
      { id: `dev_mod_${studioId}`, host: 'Modern', ver: '0.3.0' },
    ].map((d) => ({
      deviceId: d.id,
      studioId,
      hostname: d.host,
      osPlatform: 'win32',
      agentVersion: d.ver,
      deviceToken: `tok_${d.id}`,
      status: 'active',
      lastHeartbeatAt: now,
      createdAt: now,
    }))
  );
  ctx.qrSessions.push({
    sessionId,
    studioId,
    status: 'active',
    createdAt: now,
    expiresAt: new Date(expiresAt),
  });
  const token = signSessionToken({ sessionId, studioId, expiresAt }, TEST_SECRET);
  return { ctx, cookies, sessionId, token, slug, now };
}

function printerDoc(
  id: string,
  studioId: string,
  deviceId: string,
  role: 'primary' | 'backup',
  printRates: Record<string, unknown>,
  now: Date
) {
  return {
    id,
    studioId,
    deviceId,
    name: id,
    driverName: 'HP',
    role,
    isColorSupported: false,
    printMode: 'bw_only',
    supportedPaperSizes: ['A4'],
    duplexSupport: 'unsupported',
    supportedDuplexSizes: [],
    capabilityProvenance: 'driver_query',
    status: 'online',
    isDefaultOsPrinter: role === 'primary',
    isEnabled: true,
    printRates,
    lastSeenAt: now,
    createdAt: now,
    updatedAt: now,
  };
}

describe('E2E Regression: Heterogeneous Routing, Print Dispatch & Tenant Isolation', () => {
  it('handles identical and distinct effective printer rates via agent-version routing, preserves physical print jobs, and isolates tenants', async () => {
    const a = await seedShopWithDevices('std_e2e_fp_a');
    const ratesA = {
      A4: {
        black_and_white: {
          singleSidedMinor: 200,
          doubleSidedMinor: 400,
          firstPrintSingleSidedMinor: 500,
        },
      },
    };
    const ratesB = {
      A4: {
        black_and_white: {
          singleSidedMinor: 300,
          doubleSidedMinor: 600,
          firstPrintSingleSidedMinor: 700,
        },
      },
    };

    await a.ctx.db
      .collection('studio_printers')
      .insertMany([
        printerDoc(
          'prn_legacy_a',
          'std_e2e_fp_a',
          'dev_leg_std_e2e_fp_a',
          'primary',
          ratesA,
          a.now
        ),
        printerDoc('prn_modern_b', 'std_e2e_fp_a', 'dev_mod_std_e2e_fp_a', 'backup', ratesA, a.now),
      ]);

    const doc1 = 'asset_e2e_doc1_12345678';
    const doc2 = 'asset_e2e_doc2_12345678';
    await a.ctx.db.collection('photo_assets').insertMany(
      [
        { assetId: doc1, pageCount: 3 },
        { assetId: doc2, pageCount: 2 },
      ].map((d) => ({
        ...d,
        studioId: 'std_e2e_fp_a',
        sessionId: a.sessionId,
        originalFilename: `${d.assetId}.pdf`,
        mimeType: 'application/pdf',
        fileSizeBytes: 1024,
        storageKey: `studios/std_e2e_fp_a/sessions/${a.sessionId}/${d.assetId}.pdf`,
        createdAt: a.now,
      }))
    );

    const items = [
      { assetId: doc1, scaling: 'fit_to_page' },
      { assetId: doc2, scaling: 'actual_size' },
    ].map((d) => ({
      ...d,
      paperSize: 'A4',
      colorMode: 'black_and_white',
      sides: 'single_sided',
      copies: 1,
      pageSelection: 'all',
    }));
    const quoteUrl = `/public/studios/${a.slug}/sessions/${a.sessionId}/quote`;
    const authHdr = { authorization: `Bearer ${a.token}` };
    const postQuote = (targetItems: typeof items) =>
      a.ctx.app.inject({
        method: 'POST',
        url: quoteUrl,
        headers: authHdr,
        payload: { items: targetItems },
      });

    const qIdentical = await postQuote(items);
    expect(qIdentical.statusCode).toBe(200);
    expect(qIdentical.json().totalAmountMinor).toBe(1300);
    expect(qIdentical.json().pricingBreakdown).toHaveLength(1);

    await a.ctx.db
      .collection('studio_printers')
      .updateOne(
        { studioId: 'std_e2e_fp_a', id: 'prn_modern_b' },
        { $set: { printRates: ratesB } }
      );

    const qDiff = await postQuote(items);
    expect(qDiff.statusCode).toBe(200);
    expect(qDiff.json().totalAmountMinor).toBe(1900);
    expect(qDiff.json().pricingBreakdown).toHaveLength(2);

    const qReordered = await postQuote([items[1], items[0]]);
    expect(qReordered.statusCode).toBe(200);
    expect(qReordered.json().totalAmountMinor).toBe(1900);

    const orderRes = await a.ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${a.slug}/sessions/${a.sessionId}/orders`,
      headers: authHdr,
      payload: { idempotencyKey: 'idem_e2e_hetero_1', items },
    });
    expect(orderRes.statusCode).toBe(201);
    const orderId = orderRes.json().orderId;
    expect(orderRes.json().totalAmountMinor).toBe(1900);

    const payRes = await a.ctx.app.inject({
      method: 'POST',
      url: `/studios/std_e2e_fp_a/orders/${orderId}/payments/counter`,
      cookies: a.cookies,
      payload: { method: 'counter_cash', amountMinor: 1900 },
    });
    expect(payRes.statusCode).toBe(200);
    expect(payRes.json().order.paymentStatus).toBe('PAID');

    const jobs = await a.ctx.db
      .collection('print_jobs')
      .find({ studioId: 'std_e2e_fp_a', orderId })
      .toArray();
    expect(jobs).toHaveLength(2);
    expect(jobs.map((j) => j.copies)).toEqual([1, 1]);

    const b = await seedShopWithDevices('std_e2e_fp_b');
    await b.ctx.db
      .collection('studio_printers')
      .insertOne(printerDoc('prn_b', 'std_e2e_fp_b', 'dev_mod_std_e2e_fp_b', 'primary', {}, b.now));
    await b.ctx.db.collection('photo_assets').insertOne({
      assetId: 'asset_e2e_b_1234567890',
      studioId: 'std_e2e_fp_b',
      sessionId: b.sessionId,
      originalFilename: 'b.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 1024,
      pageCount: 5,
      storageKey: 'studios/std_e2e_fp_b/b.pdf',
      createdAt: b.now,
    });
    const qB = await b.ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${b.slug}/sessions/${b.sessionId}/quote`,
      headers: { authorization: `Bearer ${b.token}` },
      payload: {
        items: [{ assetId: 'asset_e2e_b_1234567890', copies: 1, pageSelection: 'all' }],
      },
    });
    expect(qB.statusCode).toBe(200);
    expect(qB.json().totalAmountMinor).toBe(1000);
    expect(qB.json().pricingBreakdown).toBeUndefined();
    await a.ctx.app.close();
    await b.ctx.app.close();
  });
});
