import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { DocumentPrintConfig, SmartPaperLayout } from '@snapprint/contracts';
import { hashSmartPaperLayout } from '@snapprint/domain/server';
import { createTestApp, seedTestStudio } from './auth-test-helper.js';
import { autoDispatchOrderPrintJobs } from './repositories/printer.repository.js';

describe('Mixed adjusted images and multi-page PDF order parity', () => {
  it('quotes, composes, persists, and dispatches 2 combined images (1 sheet) + 5-page PDF (1,3,5 = 3 sheets) without duplication', async () => {
    const ctx = await createTestApp();
    const studioId = 'studio_mixed_pdf';
    const slug = 'studio-mixed-pdf-slug';
    await seedTestStudio(ctx, studioId);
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
        id: 'printer_mixed_a4',
        studioId,
        name: 'Mixed A4',
        driverName: 'Test',
        role: 'primary',
        isEnabled: true,
        isColorSupported: false,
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
      ctx.db
        .collection('agent_devices')
        .insertOne({ deviceId: 'dev_mixed_1', studioId, status: 'active', lastHeartbeatAt: now }),
      ctx.db.collection('subscriptions').insertOne({
        studioId,
        plan: 'monthly',
        status: 'active',
        startsAt: new Date(now.getTime() - 86_400_000),
        expiresAt: new Date(now.getTime() + 86_400_000 * 30),
        updatedAt: now,
      }),
    ]);
    const sess = await ctx.app.inject({ method: 'POST', url: `/public/studios/${slug}/sessions` });
    const { session, token } = sess.json() as { session: { sessionId: string }; token: string };

    const imgBytes = new Uint8Array(
      await sharp({
        create: { width: 200, height: 150, channels: 3, background: { r: 10, g: 80, b: 160 } },
      })
        .png()
        .toBuffer()
    );
    const pdf5 = await PDFDocument.create();
    for (let i = 0; i < 5; i++) pdf5.addPage([210, 297]);
    const pdfBytes = new Uint8Array(await pdf5.save());
    const [img1, img2, pdfId] = [
      'asset_mix_i1_123456',
      'asset_mix_i2_123456',
      'asset_mix_p5_123456',
    ];
    for (const [id, name, mime, bytes, pageCount] of [
      [img1, 'one.png', 'image/png', imgBytes, 1],
      [img2, 'two.png', 'image/png', imgBytes, 1],
      [pdfId, 'five.pdf', 'application/pdf', pdfBytes, 5],
    ] as const) {
      const storageKey = `studios/${studioId}/${session.sessionId}/${id}/${name}`;
      await ctx.storage.put(storageKey, bytes, mime);
      await ctx.db.collection('photo_assets').insertOne({
        assetId: id,
        studioId,
        sessionId: session.sessionId,
        originalFilename: name,
        mimeType: mime,
        fileSizeBytes: bytes.byteLength,
        pageCount,
        storageKey,
        createdAt: now,
      });
    }

    const layout: SmartPaperLayout = {
      version: 1,
      paperSize: 'A4',
      paperWidthMm: 210,
      paperHeightMm: 297,
      colorMode: 'black_and_white',
      sides: 'single_sided',
      copies: 1,
      sources: [img1, img2].map((id) => ({
        assetId: id,
        pageSelection: 'all',
        copies: 1,
        groupId: 'cmb_mix',
      })),
      groups: [
        {
          groupId: 'cmb_mix',
          paperSize: 'A4',
          paperWidthMm: 210,
          paperHeightMm: 297,
          colorMode: 'black_and_white',
          sides: 'single_sided',
          sourceAssetIds: [img1, img2],
        },
      ],
      placements: [img1, img2].map((id, i) => ({
        assetId: id,
        pageNumber: 1,
        sourceCopyNumber: 1,
        sheetNumber: 1,
        side: 'front' as const,
        xMm: i * 100,
        yMm: 0,
        widthMm: 90,
        heightMm: 60,
        rotationDegrees: 0 as const,
        groupId: 'cmb_mix',
      })),
    };
    const items: DocumentPrintConfig[] = [
      {
        assetId: img1,
        paperSize: 'A4',
        colorMode: 'black_and_white',
        sides: 'single_sided',
        orientation: 'portrait',
        scaling: 'fit_to_page',
        pageSelection: 'all',
        copies: 1,
      },
      {
        assetId: img2,
        paperSize: 'A4',
        colorMode: 'black_and_white',
        sides: 'single_sided',
        orientation: 'portrait',
        scaling: 'fit_to_page',
        pageSelection: 'all',
        copies: 1,
      },
      {
        assetId: pdfId,
        paperSize: 'A4',
        colorMode: 'black_and_white',
        sides: 'single_sided',
        orientation: 'portrait',
        scaling: 'shrink_to_fit',
        pageSelection: '1,3,5',
        copies: 1,
      },
    ];

    const qRes = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${slug}/sessions/${session.sessionId}/quote`,
      headers: { 'x-session-token': token },
      payload: { items, smartPaperLayout: layout },
    });
    expect(qRes.statusCode).toBe(200);
    const quote = qRes.json();
    expect(quote.items).toHaveLength(2);
    expect(quote.totalSheets).toBe(4);
    expect(quote.totalAmountMinor).toBe(800);
    expect(quote.smartPaperLayout.layoutHash).toBe(hashSmartPaperLayout(layout));

    const ordRes = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${slug}/sessions/${session.sessionId}/orders`,
      headers: { 'x-session-token': token },
      payload: { idempotencyKey: 'idem_mixed_order_001', items, smartPaperLayout: layout },
    });
    expect(ordRes.statusCode).toBe(201);
    const order = ordRes.json();
    expect(order.items).toHaveLength(2);
    expect(order.totalSheets).toBe(4);
    expect(order.totalAmountMinor).toBe(800);

    const [spItem, pdfItem] = order.items;
    expect(spItem.smartPaperLayoutHash).toBe(quote.smartPaperLayout.layoutHash);
    expect(spItem.assetId).not.toBe(img1);
    expect(pdfItem.assetId).toBe(pdfId);
    expect(pdfItem.pageSelection).toBe('1,3,5');
    expect(pdfItem.scaling).toBe('shrink_to_fit');
    expect(pdfItem.smartPaperLayoutHash).toBeUndefined();

    const composedRec = await ctx.db
      .collection('photo_assets')
      .findOne({ studioId, assetId: spItem.assetId });
    const composedBin = await ctx.storage.get(String(composedRec!.storageKey));
    expect((await PDFDocument.load(composedBin!.data)).getPageCount()).toBe(1);

    await ctx.db
      .collection('orders')
      .updateOne({ studioId, orderId: order.orderId }, { $set: { paymentStatus: 'PAID' } });
    const jobs = await autoDispatchOrderPrintJobs(ctx.db, studioId, order.orderId);
    expect(jobs).toHaveLength(2);
    expect(jobs.find((j) => j.assetId === spItem.assetId)?.isPrecomposedOutput).toBe(true);
    const pdfJob = jobs.find((j) => j.assetId === pdfId);
    expect(pdfJob?.isPrecomposedOutput).toBeUndefined();
    expect(pdfJob?.pageRange).toBe('1,3,5');
    expect(pdfJob?.scaling).toBe('shrink_to_fit');
  });
});
