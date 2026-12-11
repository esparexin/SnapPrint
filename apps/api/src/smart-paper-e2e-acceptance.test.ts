import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { DocumentPrintConfig, SmartPaperLayout } from '@snapprint/contracts';
import {
  applyCropToVisualPlacement,
  hashSmartPaperLayout,
  planAddDocumentsToLayout,
  resizeVisualPlacementFromCorner,
  rotatePlacementWithClamp,
} from '@snapprint/domain';
import { createTestApp, seedTestStudio } from './auth-test-helper.js';
import { autoDispatchOrderPrintJobs } from './repositories/printer.repository.js';

async function createExif6PortraitJpeg(): Promise<Uint8Array> {
  // Raw encoded buffer 800x600 with Orientation 6 => visually upright portrait 600x800 (aspect 0.75)
  const buf = await sharp({
    create: { width: 800, height: 600, channels: 3, background: { r: 30, g: 90, b: 190 } },
  })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer();
  return new Uint8Array(buf);
}

describe('Smart Paper continuous end-to-end acceptance workflow', () => {
  it('completes EXIF portrait upload -> crop/resize/move/rotate -> Same Page -> quote -> order -> composed PDF -> 1 print job', async () => {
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
    const exifBytes = await createExif6PortraitJpeg();
    const secondBytes = new Uint8Array(
      await sharp({
        create: { width: 400, height: 250, channels: 3, background: { r: 220, g: 80, b: 40 } },
      })
        .png()
        .toBuffer()
    );
    const meta1 = await sharp(exifBytes).metadata();
    // Orientation 6 raw dims are 800x600; upright portrait aspect is 600/800 = 0.75
    expect(meta1.orientation).toBe(6);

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
    expect(cropped.widthMm).toBe(54);
    expect(cropped.heightMm).toBe(96);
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
    const added = planAddDocumentsToLayout({
      baseLayout: initialLayout,
      configs,
      pageCounts: { [a1]: 1, [a2]: 1 },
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

    const call = (path: string, body: Record<string, unknown>) =>
      ctx.app.inject({
        method: 'POST',
        url: `/public/studios/${slug}/sessions/${session.sessionId}/${path}`,
        headers: { 'x-session-token': token },
        payload: body,
      });

    const quoteRes = await call('quote', { items: configs, smartPaperLayout: added.layout });
    expect(quoteRes.statusCode).toBe(200);
    const quote = quoteRes.json();
    expect(quote.smartPaperLayout?.layoutHash).toBe(hashSmartPaperLayout(added.layout));
    expect(quote.smartPaperLayout?.layout?.placements?.[0]?.crop).toEqual(editedFirst.crop);
    expect(quote.totalSheets).toBe(1);
    expect(quote.totalAmountMinor).toBe(200);
    expect(quote.items).toHaveLength(1);

    const orderRes = await call('orders', {
      idempotencyKey: 'idem_sp_e2e_continuous',
      items: configs,
      smartPaperLayout: added.layout,
    });
    expect(orderRes.statusCode).toBe(201);
    const order = orderRes.json();
    expect(order.totalSheets).toBe(1);
    expect(order.totalAmountMinor).toBe(200);
    expect(order.items).toHaveLength(1);
    expect(order.items[0].smartPaperLayoutHash).toBe(hashSmartPaperLayout(added.layout));
    const persisted = await ctx.db
      .collection('orders')
      .findOne({ studioId, orderId: order.orderId });
    expect(persisted?.items?.[0]?.smartPaperLayoutHash).toBe(hashSmartPaperLayout(added.layout));

    const composedAssetId = order.items[0].assetId as string;
    const bin = await ctx.storage.get(
      ctx.photoAssets.find((p) => p.assetId === composedAssetId)!.storageKey
    );
    const composedPdf = await PDFDocument.load(bin!.data);
    expect(composedPdf.getPageCount()).toBe(1);
    const pageSize = composedPdf.getPage(0).getSize();
    expect(pageSize.width).toBeCloseTo((210 * 72) / 25.4, 1);
    expect(pageSize.height).toBeCloseTo((297 * 72) / 25.4, 1);

    await ctx.db
      .collection('orders')
      .updateOne({ studioId, orderId: order.orderId }, { $set: { paymentStatus: 'PAID' } });
    const jobs = await autoDispatchOrderPrintJobs(ctx.db, studioId, order.orderId);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ assetId: composedAssetId, isPrecomposedOutput: true });

    const normalRes = await call('orders', {
      idempotencyKey: 'idem_sp_e2e_normal',
      items: configs,
    });
    expect(normalRes.statusCode).toBe(201);
    const normalOrder = normalRes.json();
    expect(normalOrder.items).toHaveLength(2);
    expect(normalOrder).toMatchObject({ totalSheets: 2, totalAmountMinor: 400 });
    expect(normalOrder.items.map((i: { assetId: string }) => i.assetId)).toEqual([a1, a2]);
    await ctx.app.close();
  });
});
