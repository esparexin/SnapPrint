import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { DocumentPrintConfig, SmartPaperLayout } from '@snapprint/contracts';
import { createTestApp, seedTestStudio } from './auth-test-helper.js';
import { createMockDb } from './mock-db.js';
import { buildSmartPaperQuote } from './smart-paper-order.js';

describe('Smart Paper image-only backend enforcement', () => {
  it('rejects PDF documents in buildSmartPaperQuote', async () => {
    const { db } = createMockDb();
    const assetId = 'asset_sp_pdf_reject_01';
    const config: DocumentPrintConfig = {
      assetId,
      paperSize: 'A4',
      colorMode: 'black_and_white',
      sides: 'single_sided',
      orientation: 'portrait',
      scaling: 'fit_to_page',
      pageSelection: '1',
      copies: 1,
    };
    const layout: SmartPaperLayout = {
      version: 1,
      paperSize: 'A4',
      paperWidthMm: 210,
      paperHeightMm: 297,
      colorMode: 'black_and_white',
      sides: 'single_sided',
      copies: 1,
      sources: [{ assetId, pageSelection: '1', copies: 1 }],
      placements: [
        {
          assetId,
          pageNumber: 1,
          sourceCopyNumber: 1,
          sheetNumber: 1,
          side: 'front',
          xMm: 0,
          yMm: 0,
          widthMm: 80,
          heightMm: 50,
          rotationDegrees: 0,
        },
      ],
    };
    await expect(
      buildSmartPaperQuote(
        db,
        'studio_sp_reject',
        [{ config, filename: 'doc.pdf', mimeType: 'application/pdf', documentPageCount: 1 }],
        layout
      )
    ).rejects.toMatchObject({ code: 'SMART_PAPER_IMAGES_ONLY', statusCode: 422 });
  });

  it('rejects PDFs inside smartPaperLayout on /quote and /orders HTTP routes', async () => {
    const ctx = await createTestApp();
    const studioId = 'studio_sp_http_reject';
    const slug = 'studio-sp-http-reject-slug';
    await seedTestStudio(ctx, studioId);
    const now = new Date();
    await Promise.all([
      ctx.db
        .collection('studios')
        .updateOne({ id: studioId }, { $set: { isAcceptingOrders: true } }),
      ctx.db.collection('studio_printers').insertOne({
        id: 'printer_sp_rej',
        studioId,
        name: 'A4',
        driverName: 'Test',
        role: 'primary',
        isEnabled: true,
        isColorSupported: false,
        supportedPaperSizes: ['A4'],
        status: 'online',
        lastSeenAt: now,
        createdAt: now,
        updatedAt: now,
      }),
      ctx.db
        .collection('agent_devices')
        .insertOne({ deviceId: 'dev_rej_1', studioId, status: 'active', lastHeartbeatAt: now }),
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
    const pdf = await PDFDocument.create();
    pdf.addPage([210, 297]);
    const pdfBytes = new Uint8Array(await pdf.save());
    const pdfId = 'asset_http_pdf_123456';
    const key = `studios/${studioId}/${session.sessionId}/${pdfId}/bad.pdf`;
    await ctx.storage.put(key, pdfBytes, 'application/pdf');
    await ctx.db.collection('photo_assets').insertOne({
      assetId: pdfId,
      studioId,
      sessionId: session.sessionId,
      originalFilename: 'bad.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: pdfBytes.byteLength,
      pageCount: 1,
      storageKey: key,
      createdAt: now,
    });
    const png = new Uint8Array(
      await sharp({
        create: { width: 100, height: 100, channels: 3, background: { r: 1, g: 2, b: 3 } },
      })
        .png()
        .toBuffer()
    );
    expect(png.byteLength).toBeGreaterThan(0);
    const items: DocumentPrintConfig[] = [
      {
        assetId: pdfId,
        paperSize: 'A4',
        colorMode: 'black_and_white',
        sides: 'single_sided',
        orientation: 'portrait',
        scaling: 'fit_to_page',
        pageSelection: 'all',
        copies: 1,
      },
    ];
    const badLayout: SmartPaperLayout = {
      version: 1,
      paperSize: 'A4',
      paperWidthMm: 210,
      paperHeightMm: 297,
      colorMode: 'black_and_white',
      sides: 'single_sided',
      copies: 1,
      sources: [{ assetId: pdfId, pageSelection: 'all', copies: 1 }],
      placements: [
        {
          assetId: pdfId,
          pageNumber: 1,
          sourceCopyNumber: 1,
          sheetNumber: 1,
          side: 'front',
          xMm: 0,
          yMm: 0,
          widthMm: 80,
          heightMm: 50,
          rotationDegrees: 0,
        },
      ],
    };
    const qRes = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${slug}/sessions/${session.sessionId}/quote`,
      headers: { 'x-session-token': token },
      payload: { items, smartPaperLayout: badLayout },
    });
    expect(qRes.statusCode).toBe(422);
    expect(qRes.json().code).toBe('SMART_PAPER_IMAGES_ONLY');
    const oRes = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${slug}/sessions/${session.sessionId}/orders`,
      headers: { 'x-session-token': token },
      payload: { idempotencyKey: 'idem_sp_pdf_reject_1', items, smartPaperLayout: badLayout },
    });
    expect(oRes.statusCode).toBe(422);
    expect(oRes.json().code).toBe('SMART_PAPER_IMAGES_ONLY');

    const multiId = 'asset_http_multi_pdf_12';
    await ctx.db.collection('photo_assets').insertOne({
      assetId: multiId,
      studioId,
      sessionId: session.sessionId,
      originalFilename: 'multi.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: pdfBytes.byteLength,
      pageCount: 3,
      storageKey: key,
      createdAt: now,
    });
    const mqRes = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${slug}/sessions/${session.sessionId}/quote`,
      headers: { 'x-session-token': token },
      payload: { items: [{ assetId: multiId }] },
    });
    expect(mqRes.statusCode).toBe(400);
    expect(mqRes.json().code).toBe('VALIDATION_ERROR');
    const moRes = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${slug}/sessions/${session.sessionId}/orders`,
      headers: { 'x-session-token': token },
      payload: { idempotencyKey: 'idem_omitted_pages_multi_1', items: [{ assetId: multiId }] },
    });
    expect(moRes.statusCode).toBe(400);
    expect(moRes.json().code).toBe('VALIDATION_ERROR');
    const sqRes = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${slug}/sessions/${session.sessionId}/quote`,
      headers: { 'x-session-token': token },
      payload: { items: [{ assetId: pdfId }] },
    });
    expect(sqRes.statusCode).toBe(200);
  });
});
