import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { DocumentPrintConfig, SmartPaperLayout } from '@snapprint/contracts';
import {
  applyCropToVisualPlacement,
  planAddDocumentsToLayout,
  resizeVisualPlacementFromCorner,
  rotatePlacementWithClamp,
  updateSmartPaperSettings,
} from '@snapprint/domain';
import { hashSmartPaperLayout } from '@snapprint/domain/server';
import { createTestApp, seedTestStudio } from './auth-test-helper.js';
import { autoDispatchOrderPrintJobs } from './repositories/printer.repository.js';
describe('Smart Paper continuous end-to-end acceptance workflow', () => {
  it('preserves edited EXIF images through colour and orientation changes, quote, composed PDF, and dispatch', async () => {
    const ctx = await createTestApp();
    const studioId = 'studio_sp_e2e';
    const slug = 'studio-sp-e2e-slug';
    await seedTestStudio(ctx, studioId);
    const now = new Date();
    const bwRate = { singleSidedMinor: 200, doubleSidedMinor: 300 };
    const clrRate = { singleSidedMinor: 1000, doubleSidedMinor: 1800 };
    const printer = {
      id: 'printer_sp_e2e_a4',
      studioId,
      name: 'E2E A4',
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
    };
    await Promise.all([
      ctx.db.collection('studios').updateOne(
        { id: studioId },
        {
          $set: {
            isAcceptingOrders: true,
            settings: {
              currency: 'INR',
              printRates: { A4: { black_and_white: bwRate, color: clrRate } },
            },
          },
        }
      ),
      ctx.db.collection('studio_printers').insertOne(printer),
      ctx.db
        .collection('agent_devices')
        .insertOne({ deviceId: 'dev_sp_e2e_1', studioId, status: 'active', lastHeartbeatAt: now }),
      ctx.db.collection('subscriptions').insertOne({
        studioId,
        plan: 'monthly',
        status: 'active',
        startsAt: new Date(now.getTime() - 86_400_000),
        expiresAt: new Date(now.getTime() + 86_400_000 * 30),
        updatedAt: now,
      }),
    ]);
    const sessRes = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${slug}/sessions`,
    });
    const { session, token } = sessRes.json() as { session: { sessionId: string }; token: string };
    const exifBytes = await sharp({
      create: { width: 800, height: 600, channels: 3, background: { r: 30, g: 90, b: 190 } },
    })
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();
    const secondBytes = await sharp({
      create: { width: 400, height: 250, channels: 3, background: { r: 220, g: 80, b: 40 } },
    })
      .png()
      .toBuffer();
    expect((await sharp(exifBytes).metadata()).orientation).toBe(6);
    const a1 = 'asset_e2e_portrait_01';
    const a2 = 'asset_e2e_landscape_02';
    for (const [id, name, mime, bytes] of [
      [a1, 'portrait-exif6.jpg', 'image/jpeg', exifBytes] as const,
      [a2, 'second-card.png', 'image/png', secondBytes] as const,
    ]) {
      const storageKey = `studios/${studioId}/sessions/${session.sessionId}/${id}/${name}`;
      await ctx.storage.put(storageKey, bytes, mime);
      ctx.photoAssets.push({
        assetId: id,
        studioId,
        sessionId: session.sessionId,
        originalFilename: name,
        mimeType: mime,
        fileSizeBytes: bytes.byteLength,
        pageCount: 1,
        storageKey,
        createdAt: now,
      });
    }
    const basePlacement = {
      assetId: a1,
      pageNumber: 1,
      sourceCopyNumber: 1,
      sheetNumber: 1,
      side: 'front' as const,
      xMm: 10,
      yMm: 10,
      widthMm: 90,
      heightMm: 120,
      rotationDegrees: 0 as const,
      dimensionsConfirmed: true,
      groupId: 'grp_main',
    };
    const cropped = applyCropToVisualPlacement(
      basePlacement,
      210,
      297,
      { xRatio: 0.1, yRatio: 0.1, widthRatio: 0.6, heightRatio: 0.8 },
      0.75
    );
    expect(cropped).toMatchObject({ widthMm: 54, heightMm: 96 });
    const resized = resizeVisualPlacementFromCorner(cropped, 210, 297, 'se', 10, 18);
    const withResize = { ...cropped, ...resized, xMm: 15, yMm: 12 };
    const rotated = rotatePlacementWithClamp(withResize, 210, 297, 90);
    const editedFirst = { ...withResize, ...rotated };
    const initialLayout: SmartPaperLayout = {
      version: 1,
      paperSize: 'A4',
      paperWidthMm: 210,
      paperHeightMm: 297,
      colorMode: 'black_and_white',
      sides: 'single_sided',
      copies: 1,
      sources: [{ assetId: a1, pageSelection: '1', copies: 1 }],
      placements: [{ ...editedFirst, groupId: undefined }],
    };
    const configs: DocumentPrintConfig[] = [a1, a2].map((assetId) => ({
      assetId,
      paperSize: 'A4',
      colorMode: 'black_and_white',
      sides: 'single_sided',
      orientation: 'portrait',
      scaling: 'fit_to_page',
      pageSelection: '1',
      copies: 1,
    }));
    const pageCounts = { [a1]: 1, [a2]: 1 };
    const first = configs[0]!;
    const landscape = { ...first, orientation: 'landscape' as const };
    const changed = updateSmartPaperSettings(initialLayout, first, landscape, pageCounts);
    if ('reason' in changed) throw new Error(changed.reason);
    const added = planAddDocumentsToLayout({
      baseLayout: changed.layout,
      configs,
      pageCounts,
      aspectRatios: new Map([
        [a1, 0.75],
        [a2, 400 / 250],
      ]),
      cardIds: new Set(),
      cropsByAsset: new Map([[a1, editedFirst.crop!]]),
      newAssetIds: [a2],
      mode: 'same_page',
      targetFace: { groupId: 'default', sheetNumber: 1, side: 'front' },
    });
    expect(added.unplacedAssetIds).toEqual([]);
    expect(added.layout.placements).toHaveLength(2);
    expect(added.layout.placements[0]).toMatchObject({ ...editedFirst, groupId: 'default' });
    const call = async (path: 'quote' | 'orders', payload: Record<string, unknown>) => {
      const response = await ctx.app.inject({
        method: 'POST',
        url: `/public/studios/${slug}/sessions/${session.sessionId}/${path}`,
        headers: { 'x-session-token': token },
        payload,
      });
      expect(response.statusCode).toBe(path === 'quote' ? 200 : 201);
      return response.json();
    };
    const orders = ctx.db.collection('orders');
    const dispatchPaid = async (orderId: string) => {
      await orders.updateOne({ studioId, orderId }, { $set: { paymentStatus: 'PAID' } });
      return autoDispatchOrderPrintJobs(ctx.db, studioId, orderId);
    };
    const update = { ...landscape, colorMode: 'color' as const };
    const settings = updateSmartPaperSettings(added.layout, landscape, update, pageCounts);
    if ('reason' in settings) throw new Error(settings.reason);
    const { layout: smartPaperLayout } = settings;
    const hash = hashSmartPaperLayout(smartPaperLayout);
    const updatedConfigs = [update, { ...update, assetId: a2 }];
    expect(smartPaperLayout.placements).toEqual(added.layout.placements);
    const quote = await call('quote', { items: updatedConfigs, smartPaperLayout });
    expect(quote.smartPaperLayout?.layoutHash).toBe(hash);
    expect(quote).toMatchObject({
      totalSheets: 1,
      totalAmountMinor: 1000,
      items: [{ orientation: 'landscape' }],
    });
    const order = await call('orders', {
      idempotencyKey: 'idem_sp_e2e_continuous',
      items: updatedConfigs,
      smartPaperLayout,
    });
    expect(order).toMatchObject({ totalSheets: 1, totalAmountMinor: 1000 });
    expect(order.items[0].filename).toMatch(/^Smart Paper Layout/);
    const persisted = await orders.findOne({ studioId, orderId: order.orderId });
    expect(persisted?.items?.[0]).toMatchObject({
      smartPaperLayoutHash: hash,
      orientation: 'landscape',
    });
    const composedAssetId = order.items[0].assetId as string;
    const bin = await ctx.storage.get(
      ctx.photoAssets.find((p) => p.assetId === composedAssetId)!.storageKey
    );
    const composedPdf = await PDFDocument.load(bin!.data);
    expect(composedPdf.getPageCount()).toBe(1);
    const { width, height } = composedPdf.getPage(0).getSize();
    expect([width, height].map((value) => Math.round((value * 25.4) / 72))).toEqual([297, 210]);
    const jobs = await dispatchPaid(order.orderId);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({
      assetId: composedAssetId,
      isPrecomposedOutput: true,
      orientation: 'landscape',
    });
    const normalItems = [landscape, configs[1]!];
    const normalQuote = await call('quote', { items: normalItems });
    expect(normalQuote.items[0]).toMatchObject({ assetId: a1, orientation: 'landscape' });
    const normalOrder = await call('orders', {
      idempotencyKey: 'idem_sp_e2e_normal',
      items: normalItems,
    });
    expect(normalOrder).toMatchObject({
      totalSheets: 2,
      totalAmountMinor: 400,
      items: [{ assetId: a1, orientation: 'landscape' }, { assetId: a2 }],
    });
    const normalJobs = await dispatchPaid(normalOrder.orderId);
    const landscapeJob = normalJobs.find((job) => job.assetId === a1);
    expect(landscapeJob).toMatchObject({ assetId: a1, orientation: 'landscape' });
    expect(landscapeJob?.isPrecomposedOutput).toBeUndefined();
    await ctx.app.close();
  });
});
