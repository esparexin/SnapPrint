import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { DocumentPrintConfig, SmartPaperLayout } from '@snapprint/contracts';
import { getSmartPaperPrintablePageCount, planAddDocumentsToLayout } from '@snapprint/domain';
import { createTestApp, seedTestStudio } from './auth-test-helper.js';
import { autoDispatchOrderPrintJobs } from './repositories/printer.repository.js';

async function setupFixture() {
  const ctx = await createTestApp();
  const studioId = 'studio_sp_uat';
  await seedTestStudio(ctx, studioId);
  const slug = 'studio-sp-uat-slug';
  const now = new Date();
  await Promise.all([
    ctx.db.collection('studios').updateOne(
      { id: studioId },
      {
        $set: {
          isAcceptingOrders: true,
          settings: {
            currency: 'INR',
            printRates: {
              A4: { black_and_white: { singleSidedMinor: 200, doubleSidedMinor: 300 } },
            },
          },
        },
      }
    ),
    ctx.db.collection('studio_printers').insertOne({
      id: 'printer_sp_uat_a4',
      studioId,
      name: 'Studio A4',
      driverName: 'Test',
      role: 'primary',
      isEnabled: true,
      isColorSupported: true,
      supportedPaperSizes: ['A4'],
      duplexSupport: 'supported',
      supportedDuplexSizes: ['A4'],
      capabilityProvenance: 'verified',
      status: 'online',
      isDefaultOsPrinter: true,
      lastSeenAt: now,
      createdAt: now,
      updatedAt: now,
    }),
    ctx.db.collection('agent_devices').insertOne({
      deviceId: 'dev_sp_uat_1',
      studioId,
      status: 'active',
      lastHeartbeatAt: now,
    }),
    ctx.db.collection('subscriptions').insertOne({
      studioId,
      plan: 'monthly',
      status: 'active',
      startsAt: new Date(now.getTime() - 86_400_000),
      expiresAt: new Date(now.getTime() + 86_400_000 * 30),
      updatedAt: now,
    }),
  ]);
  const s = await ctx.app.inject({ method: 'POST', url: `/public/studios/${slug}/sessions` });
  const { session, token } = s.json() as { session: { sessionId: string }; token: string };
  const png = new Uint8Array(
    await sharp({
      create: { width: 120, height: 80, channels: 3, background: { r: 24, g: 140, b: 220 } },
    })
      .png()
      .toBuffer()
  );
  const assetIds = ['asset_sp_uat_photo_01', 'asset_sp_uat_photo_02', 'asset_sp_uat_photo_03'];
  for (const [idx, assetId] of assetIds.entries()) {
    const key = `studios/${studioId}/sessions/${session.sessionId}/${assetId}/p${idx + 1}.png`;
    ctx.photoAssets.push({
      assetId,
      studioId,
      sessionId: session.sessionId,
      originalFilename: `photo-${idx + 1}.png`,
      mimeType: 'image/png',
      fileSizeBytes: png.byteLength,
      pageCount: 1,
      storageKey: key,
      createdAt: now,
    });
    await ctx.storage.put(key, png, 'image/png');
  }
  const makeConfig = (assetId: string): DocumentPrintConfig => ({
    assetId,
    paperSize: 'A4',
    colorMode: 'black_and_white',
    sides: 'single_sided',
    orientation: 'portrait',
    scaling: 'fit_to_page',
    pageSelection: 'all',
    copies: 1,
  });
  const post = (path: string, payload: Record<string, unknown>) =>
    ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${slug}/sessions/${session.sessionId}/${path}`,
      headers: { Authorization: `Bearer ${token}` },
      payload,
    });
  return { ctx, studioId, assetIds, makeConfig, post };
}

const singleLayout = (assetId: string): SmartPaperLayout => ({
  version: 1,
  paperSize: 'A4',
  paperWidthMm: 210,
  paperHeightMm: 297,
  colorMode: 'black_and_white',
  sides: 'single_sided',
  copies: 1,
  sources: [{ assetId, pageSelection: 'all', copies: 1, groupId: 'g_main' }],
  groups: [
    {
      groupId: 'g_main',
      paperSize: 'A4',
      paperWidthMm: 210,
      paperHeightMm: 297,
      colorMode: 'black_and_white',
      sides: 'single_sided',
      sourceAssetIds: [assetId],
    },
  ],
  placements: [
    {
      assetId,
      pageNumber: 1,
      sourceCopyNumber: 1,
      sheetNumber: 1,
      side: 'front',
      xMm: 10,
      yMm: 10,
      widthMm: 90,
      heightMm: 60,
      rotationDegrees: 0,
      groupId: 'g_main',
    },
  ],
});

const planAdd = (
  baseLayout: SmartPaperLayout,
  configs: DocumentPrintConfig[],
  newId: string,
  mode: 'same_page' | 'different_page'
) =>
  planAddDocumentsToLayout({
    baseLayout,
    configs,
    pageCounts: Object.fromEntries(configs.map((c) => [c.assetId, 1])),
    aspectRatios: new Map(configs.map((c) => [c.assetId, 1.5])),
    cardIds: new Set(),
    cropsByAsset: new Map(),
    newAssetIds: [newId],
    mode,
    targetFace: { groupId: 'g_main', sheetNumber: 1, side: 'front' },
  });

describe('Smart Paper Same Page UAT scenarios (quote, order, PDF, dispatch)', () => {
  it('places 2 and 3 images on one sheet as 1 printable page, 1 sheet price, 1 PDF page, and 1 print job', async () => {
    const f = await setupFixture();
    const configs = f.assetIds.map(f.makeConfig);
    const two = planAdd(
      singleLayout(f.assetIds[0]!),
      configs.slice(0, 2),
      f.assetIds[1]!,
      'same_page'
    );
    expect(two.unplacedAssetIds).toEqual([]);
    expect(getSmartPaperPrintablePageCount(two.layout)).toBe(1);
    const qRes = await f.post('quote', {
      items: configs.slice(0, 2),
      smartPaperLayout: two.layout,
    });
    expect(qRes.statusCode).toBe(200);
    expect(qRes.json()).toMatchObject({ totalSheets: 1, totalAmountMinor: 200 });
    expect(qRes.json().items).toHaveLength(1);

    const three = planAdd(two.layout, configs, f.assetIds[2]!, 'same_page');
    expect(three.unplacedAssetIds).toEqual([]);
    expect(getSmartPaperPrintablePageCount(three.layout)).toBe(1);
    const oRes = await f.post('orders', {
      idempotencyKey: 'idem_sp_uat_3_on_1',
      items: configs,
      smartPaperLayout: three.layout,
    });
    expect(oRes.statusCode).toBe(201);
    const order = oRes.json();
    expect(order.items).toHaveLength(1);
    expect(order).toMatchObject({ totalSheets: 1, totalAmountMinor: 200 });
    const composedId = order.items[0].assetId as string;
    expect(f.assetIds).not.toContain(composedId);
    const bin = await f.ctx.storage.get(
      f.ctx.photoAssets.find((a) => a.assetId === composedId)!.storageKey
    );
    expect((await PDFDocument.load(bin!.data)).getPageCount()).toBe(1);

    await f.ctx.db
      .collection('orders')
      .updateOne(
        { studioId: f.studioId, orderId: order.orderId },
        { $set: { paymentStatus: 'PAID' } }
      );
    const jobs = await autoDispatchOrderPrintJobs(f.ctx.db, f.studioId, order.orderId);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ assetId: composedId, isPrecomposedOutput: true });
    await f.ctx.app.close();
  });

  it('prices different pages as 2 sheets and whole-layout copies without double-counting sources', async () => {
    const f = await setupFixture();
    const configs = f.assetIds.slice(0, 2).map(f.makeConfig);
    const diff = planAdd(singleLayout(f.assetIds[0]!), configs, f.assetIds[1]!, 'different_page');
    expect(getSmartPaperPrintablePageCount(diff.layout)).toBe(2);
    const diffQuote = await f.post('quote', { items: configs, smartPaperLayout: diff.layout });
    expect(diffQuote.json()).toMatchObject({ totalSheets: 2, totalAmountMinor: 400 });

    const same = planAdd(singleLayout(f.assetIds[0]!), configs, f.assetIds[1]!, 'same_page');
    const copyRes = await f.post('orders', {
      idempotencyKey: 'idem_sp_uat_2_copies',
      items: configs,
      smartPaperLayout: { ...same.layout, copies: 2 },
    });
    expect(copyRes.statusCode).toBe(201);
    const order = copyRes.json();
    expect(order.items).toHaveLength(2);
    expect(order).toMatchObject({ totalSheets: 2, totalAmountMinor: 400 });
    await f.ctx.db
      .collection('orders')
      .updateOne(
        { studioId: f.studioId, orderId: order.orderId },
        { $set: { paymentStatus: 'PAID' } }
      );
    const jobs = await autoDispatchOrderPrintJobs(f.ctx.db, f.studioId, order.orderId);
    expect(jobs).toHaveLength(2);
    expect(jobs.every((j) => j.copies === 1 && j.isPrecomposedOutput === true)).toBe(true);
    await f.ctx.app.close();
  });
});
