import { afterEach, describe, expect, it } from 'vitest';
import { createTestApp, seedTestStudio, TestAuthContext } from './auth-test-helper.js';
import { signSessionToken } from './session-token.js';

const TEST_SECRET = 'test-session-secret-at-least-32-chars-long!';

async function seedCustomerSessionAndDocs(ctx: TestAuthContext, studioId: string, pages: number[]) {
  const now = new Date();
  const exp = new Date(now.getTime() + 3600000);
  await ctx.db.collection('subscriptions').insertOne({
    studioId,
    plan: 'quarterly',
    status: 'active',
    startsAt: now,
    expiresAt: new Date(now.getTime() + 7776000000),
    updatedAt: now,
  });
  await ctx.db.collection('agent_devices').insertOne({
    deviceId: `dev_${studioId}`,
    studioId,
    hostname: 'POS',
    osPlatform: 'win32',
    agentVersion: '1.0.0',
    deviceToken: `dvt_${studioId}`,
    status: 'active',
    lastHeartbeatAt: now,
    createdAt: now,
  });
  await ctx.db.collection('studio_printers').insertOne({
    id: `prn_${studioId}_bw`,
    studioId,
    name: 'HP',
    role: 'active_bw',
    isColorSupported: false,
    supportedPaperSizes: ['A4'],
    status: 'online',
    isDefaultOsPrinter: true,
    lastSeenAt: now,
    createdAt: now,
    updatedAt: now,
  });
  const sessionId = `qr_sess_${studioId}_1`;
  ctx.qrSessions.push({ sessionId, studioId, status: 'active', createdAt: now, expiresAt: exp });
  const assetIds = pages.map((pageCount, idx) => {
    const assetId = `asset_doc_${studioId}_${idx + 1}`;
    ctx.photoAssets.push({
      assetId,
      studioId,
      sessionId,
      originalFilename: `d${idx}.pdf`,
      mimeType: 'application/pdf',
      fileSizeBytes: 1024,
      pageCount,
      storageKey: `${studioId}/${assetId}.pdf`,
      createdAt: now,
    });
    return assetId;
  });
  const token = signSessionToken(
    { sessionId, studioId, expiresAt: exp.toISOString() },
    TEST_SECRET
  );
  return { sessionId, assetIds, headers: { authorization: `Bearer ${token}` } };
}

function docOrderItem(assetId: string, copies: number) {
  return {
    assetId,
    paperSize: 'A4' as const,
    colorMode: 'black_and_white' as const,
    sides: 'single_sided' as const,
    orientation: 'portrait' as const,
    scaling: 'fit_to_page' as const,
    pageSelection: 'all' as const,
    copies,
  };
}

const patchProfile = (
  ctx: TestAuthContext,
  studioId: string,
  cookies: Record<string, string>,
  payload: object
) => ctx.app.inject({ method: 'PATCH', url: `/studios/${studioId}/profile`, cookies, payload });

const submitOrder = (
  ctx: TestAuthContext,
  url: string,
  headers: Record<string, string>,
  idempotencyKey: string,
  items: ReturnType<typeof docOrderItem>[]
) => ctx.app.inject({ method: 'POST', url, headers, payload: { idempotencyKey, items } });

describe('Prints Allowed operator customization & storefront enforcement', () => {
  let ctx: TestAuthContext | null = null;
  afterEach(async () => {
    if (ctx) {
      await ctx.app.close();
      ctx = null;
    }
  });

  it('persists custom autoPrintMaxPages and isAutoPrintEnabled via PATCH /studios/:studioId/profile and rejects invalid bounds', async () => {
    ctx = await createTestApp();
    const { studioId, cookies } = await seedTestStudio(ctx, 'std_prints_cfg');

    const updateRes = await patchProfile(ctx, studioId, cookies, {
      autoPrintMaxPages: 75,
      isAutoPrintEnabled: true,
    });
    expect(updateRes.statusCode).toBe(200);
    expect(updateRes.json().studio.capabilities?.autoPrintMaxPages).toBe(75);
    expect(updateRes.json().studio.capabilities?.isAutoPrintEnabled).toBe(true);

    const disableRes = await patchProfile(ctx, studioId, cookies, { isAutoPrintEnabled: false });
    expect(disableRes.statusCode).toBe(200);
    expect(disableRes.json().studio.capabilities?.autoPrintMaxPages).toBe(75);
    expect(disableRes.json().studio.capabilities?.isAutoPrintEnabled).toBe(false);

    for (const invalid of [0, 501, 12.5]) {
      const badRes = await patchProfile(ctx, studioId, cookies, { autoPrintMaxPages: invalid });
      expect(badRes.statusCode).toBe(400);
    }
  });

  it('exposes effective Prints Allowed limit on GET /public/studios/:slug and hides disabled/legacy limits', async () => {
    ctx = await createTestApp();
    const { studioId, cookies } = await seedTestStudio(ctx, 'std_prints_pub');
    const studio = ctx.studios.find((s) => s.id === studioId)!;

    const legacyRes = await ctx.app.inject({
      method: 'GET',
      url: `/public/studios/${studio.slug}`,
    });
    expect(legacyRes.statusCode).toBe(200);
    expect(legacyRes.json().capabilities.isAutoPrintEnabled).toBe(false);
    expect(legacyRes.json().capabilities.autoPrintMaxPages).toBeUndefined();

    await patchProfile(ctx, studioId, cookies, { autoPrintMaxPages: 45, isAutoPrintEnabled: true });
    const enabledRes = await ctx.app.inject({
      method: 'GET',
      url: `/public/studios/${studio.slug}`,
    });
    expect(enabledRes.statusCode).toBe(200);
    expect(enabledRes.json().capabilities.isAutoPrintEnabled).toBe(true);
    expect(enabledRes.json().capabilities.autoPrintMaxPages).toBe(45);

    await patchProfile(ctx, studioId, cookies, { isAutoPrintEnabled: false });
    const disabledRes = await ctx.app.inject({
      method: 'GET',
      url: `/public/studios/${studio.slug}`,
    });
    expect(disabledRes.statusCode).toBe(200);
    expect(disabledRes.json().capabilities.isAutoPrintEnabled).toBe(false);
  });

  it('enforces exact boundary, rejects single/multi-doc excess with 422 PRINTS_LIMIT_EXCEEDED, and updates immediately', async () => {
    ctx = await createTestApp();
    const { studioId, cookies } = await seedTestStudio(ctx, 'std_prints_ord');
    const studio = ctx.studios.find((s) => s.id === studioId)!;
    studio.contactPhone = '+919876543210';
    studio.capabilities = {
      autoPrintMaxPages: 5,
      isAutoPrintEnabled: true,
      supportsColor: true,
      supportsBlackAndWhite: true,
      supportedPaperSizes: ['A4'],
    };
    const { sessionId, assetIds, headers } = await seedCustomerSessionAndDocs(
      ctx,
      studioId,
      [3, 2]
    );
    const url = `/public/studios/${studio.slug}/sessions/${sessionId}/orders`;

    const exactRes = await submitOrder(ctx, url, headers, 'idem_exact_1', [
      docOrderItem(assetIds[0]!, 1),
      docOrderItem(assetIds[1]!, 1),
    ]);
    expect(exactRes.statusCode).toBe(201);

    const singleOverRes = await submitOrder(ctx, url, headers, 'idem_single_over', [
      docOrderItem(assetIds[0]!, 2),
    ]);
    expect(singleOverRes.statusCode).toBe(422);
    expect(singleOverRes.json().code).toBe('PRINTS_LIMIT_EXCEEDED');
    expect(singleOverRes.json().message).toContain('up to 5 sheets per order');
    expect(singleOverRes.json().message).toContain('+919876543210');

    studio.contactPhone = undefined;
    const multiOverRes = await submitOrder(ctx, url, headers, 'idem_multi_over', [
      docOrderItem(assetIds[0]!, 1),
      docOrderItem(assetIds[1]!, 2),
    ]);
    expect(multiOverRes.statusCode).toBe(422);
    expect(multiOverRes.json().code).toBe('PRINTS_LIMIT_EXCEEDED');
    expect(multiOverRes.json().message).toBe(
      'This store allows up to 5 sheets per order. For a larger quantity, please contact the store owner.'
    );

    await patchProfile(ctx, studioId, cookies, { isAutoPrintEnabled: false });
    const unlimitedRes = await submitOrder(ctx, url, headers, 'idem_unlimited_now', [
      docOrderItem(assetIds[0]!, 1),
      docOrderItem(assetIds[1]!, 2),
    ]);
    expect(unlimitedRes.statusCode).toBe(201);
  });

  it('allows large orders when a legacy studio has undefined capabilities', async () => {
    ctx = await createTestApp();
    const { studioId } = await seedTestStudio(ctx, 'std_prints_legacy');
    const studio = ctx.studios.find((s) => s.id === studioId)!;
    studio.capabilities = undefined;
    const { sessionId, assetIds, headers } = await seedCustomerSessionAndDocs(ctx, studioId, [600]);
    const url = `/public/studios/${studio.slug}/sessions/${sessionId}/orders`;

    const res = await submitOrder(ctx, url, headers, 'idem_legacy_ok', [
      docOrderItem(assetIds[0]!, 1),
    ]);
    expect(res.statusCode).toBe(201);
  });
});
