import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { createTestApp, seedTestStudio } from './auth-test-helper.js';
import { composeNUpPdf } from './pdf-nup-composer.js';
import { autoDispatchOrderPrintJobs } from './repositories/print-job-dispatch.repository.js';

describe('PDF Pages per Sheet (N-up) quote, composition & dispatch parity', () => {
  it('validates, quotes, composes N-up PDFs with auto orientation, replays idempotently, and dispatches precomposed jobs', async () => {
    const ctx = await createTestApp();
    const studioId = 'studio_nup_1';
    const slug = 'studio-nup-1-slug';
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
        id: 'printer_nup_1',
        studioId,
        name: 'N-Up Printer',
        driverName: 'Test',
        role: 'primary',
        isEnabled: true,
        isColorSupported: false,
        supportedPaperSizes: ['A4'],
        duplexSupport: 'supported',
        supportedDuplexSizes: ['A4'],
        capabilityProvenance: 'verified',
        printableMarginsMm: { topMm: 4, rightMm: 4, bottomMm: 4, leftMm: 4 },
        status: 'online',
        isDefaultOsPrinter: true,
        lastSeenAt: now,
        createdAt: now,
        updatedAt: now,
      }),
      ctx.db
        .collection('agent_devices')
        .insertOne({ deviceId: 'dev_nup_1', studioId, status: 'active', lastHeartbeatAt: now }),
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
    const pdf5 = await PDFDocument.create();
    for (let i = 0; i < 5; i++)
      pdf5.addPage([595.28, 841.89]).drawRectangle({ x: 30, y: 30, width: 200, height: 100 });
    const pdfBytes = new Uint8Array(await pdf5.save());
    const [pdfAssetId, imgAssetId] = ['asset_nup_pdf_123456', 'asset_nup_img_123456'];
    const pdfKey = `studios/${studioId}/${session.sessionId}/${pdfAssetId}/notes.pdf`;
    await ctx.storage.put(pdfKey, pdfBytes, 'application/pdf');
    await ctx.storage.put(
      `studios/${studioId}/${session.sessionId}/${imgAssetId}/pic.png`,
      new Uint8Array([137, 80, 78, 71]),
      'image/png'
    );
    await ctx.db.collection('photo_assets').insertMany([
      {
        assetId: pdfAssetId,
        studioId,
        sessionId: session.sessionId,
        originalFilename: 'notes.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: pdfBytes.byteLength,
        pageCount: 5,
        storageKey: pdfKey,
        createdAt: now,
      },
      {
        assetId: imgAssetId,
        studioId,
        sessionId: session.sessionId,
        originalFilename: 'pic.png',
        mimeType: 'image/png',
        fileSizeBytes: 4,
        pageCount: 1,
        storageKey: `studios/${studioId}/${session.sessionId}/${imgAssetId}/pic.png`,
        createdAt: now,
      },
    ]);

    const headers = { 'x-session-token': token };

    // 1. Reject images & single-page selections when pagesPerSheet > 1
    const imgNup = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${slug}/sessions/${session.sessionId}/quote`,
      headers,
      payload: {
        items: [{ assetId: imgAssetId, paperSize: 'A4', pagesPerSheet: 2, copies: 1 }],
      },
    });
    expect(imgNup.statusCode).toBe(422);

    const singlePageNup = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${slug}/sessions/${session.sessionId}/quote`,
      headers,
      payload: {
        items: [
          { assetId: pdfAssetId, paperSize: 'A4', pageSelection: '1', pagesPerSheet: 2, copies: 1 },
        ],
      },
    });
    expect(singlePageNup.statusCode).toBe(422);

    // 2. Reject 4-up duplex on 4 pages (1 printed face cannot be double-sided)
    const oneFaceDuplex = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${slug}/sessions/${session.sessionId}/quote`,
      headers,
      payload: {
        items: [
          {
            assetId: pdfAssetId,
            paperSize: 'A4',
            sides: 'double_sided',
            pageSelection: '1-4',
            pagesPerSheet: 4,
            copies: 1,
          },
        ],
      },
    });
    expect(oneFaceDuplex.statusCode).toBe(422);

    // 3. Submit a 2-up auto-orientation single-sided order on 5 pages -> 3 Landscape A4 faces
    const submitPayload = {
      idempotencyKey: 'idem_nup_order_1234',
      items: [
        {
          assetId: pdfAssetId,
          paperSize: 'A4',
          colorMode: 'black_and_white',
          sides: 'single_sided',
          orientation: 'auto',
          scaling: 'fit_to_page',
          pageSelection: '1-5',
          pagesPerSheet: 2,
          copies: 2,
        },
      ],
    };
    const res1 = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${slug}/sessions/${session.sessionId}/orders`,
      headers,
      payload: submitPayload,
    });
    expect(res1.statusCode).toBe(201);
    const order = res1.json();
    expect(order.totalSheets).toBe(6);
    expect(order.totalAmountMinor).toBe(1200);
    expect(order.items[0].pagesPerSheet).toBe(2);
    expect(order.items[0].pageSelection).toBe('1-5');
    expect(order.items[0].orientation).toBe('landscape');
    expect(order.items[0].outputHashSha256).toMatch(/^[a-f0-9]{64}$/);
    const composedAssetId = order.items[0].assetId as string;
    expect(composedAssetId).not.toBe(pdfAssetId);

    // Composed PDF exists in storage, has 3 landscape faces, and is excluded from public upload listing.
    const composedDoc = await ctx.db
      .collection<{ storageKey: string }>('photo_assets')
      .findOne({ studioId, assetId: composedAssetId });
    expect(composedDoc).toBeTruthy();
    const storedPdf = await ctx.storage.get(composedDoc!.storageKey);
    expect(storedPdf).toBeTruthy();
    const parsedComposed = await PDFDocument.load(storedPdf!.data);
    expect(parsedComposed.getPageCount()).toBe(3);
    const firstFaceSize = parsedComposed.getPage(0).getSize();
    expect(firstFaceSize.width).toBeGreaterThan(firstFaceSize.height);

    const sessionList = await ctx.app.inject({
      method: 'GET',
      url: `/public/studios/${slug}/sessions/${session.sessionId}/assets`,
      headers,
    });
    expect((sessionList.json().assets as Array<{ assetId: string }>).map((a) => a.assetId)).toEqual(
      [pdfAssetId, imgAssetId]
    );

    // 4. Idempotent replay returns exact same order without duplicating composed assets
    const resReplay = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${slug}/sessions/${session.sessionId}/orders`,
      headers,
      payload: submitPayload,
    });
    expect(resReplay.statusCode).toBe(200);
    expect(resReplay.json().orderId).toBe(order.orderId);

    // 5. Mark paid & verify print job dispatches precomposed asset with pageRange=all (undefined on job)
    await ctx.db
      .collection('orders')
      .updateOne({ studioId, orderId: order.orderId }, { $set: { paymentStatus: 'PAID' } });
    const jobs = await autoDispatchOrderPrintJobs(ctx.db, studioId, order.orderId);
    expect(jobs).toHaveLength(1);
    const job = jobs[0]!;
    expect(job.assetId).toBe(composedAssetId);
    expect(job.isPrecomposedOutput).toBe(true);
    expect(job.pageRange).toBeUndefined();
    expect(job.copies).toBe(2);
    expect(job.orientation).toBe('landscape');
  });

  it('composes 3-up (2x2 leaving slot 4 empty) and 4-up portrait PDFs cleanly', async () => {
    const src = await PDFDocument.create();
    for (let i = 0; i < 5; i++) {
      const p = src.addPage([595.28, 841.89]);
      p.drawRectangle({ x: 20, y: 20, width: 100, height: 100 });
    }
    const bytes = new Uint8Array(await src.save());
    for (const perSheet of [3, 4] as const) {
      const out = await composeNUpPdf({
        sourcePdfBytes: bytes,
        pageSelection: '1-5',
        documentPageCount: 5,
        pagesPerSheet: perSheet,
        requestedOrientation: 'auto',
        basePaperWidthMm: 210,
        basePaperHeightMm: 297,
      });
      const parsed = await PDFDocument.load(out.pdf);
      expect(parsed.getPageCount()).toBe(2);
      expect(out.orientation).toBe('portrait');
      expect(out.sheetWidthMm).toBe(210);
      expect(out.sheetHeightMm).toBe(297);
    }
  });
});
