import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { createTestApp, seedTestStudio } from './auth-test-helper.js';

describe('Single-page and multi-page PDF pageSelection quotes', () => {
  it('rejects empty pageSelection and accurately quotes 1, 1-3, 1,3,5, and all', async () => {
    const ctx = await createTestApp();
    const studioId = 'studio_pdf_sel';
    const slug = 'studio-pdf-sel-slug';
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
        id: 'printer_pdf_sel',
        studioId,
        name: 'PDF Printer',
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
        .insertOne({ deviceId: 'dev_pdf_1', studioId, status: 'active', lastHeartbeatAt: now }),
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

    const pdf1 = await PDFDocument.create();
    pdf1.addPage([210, 297]);
    const pdf5 = await PDFDocument.create();
    for (let i = 0; i < 5; i++) pdf5.addPage([210, 297]);
    const [a1, a5] = ['asset_pdf_1_12345678', 'asset_pdf_5_12345678'];
    for (const [id, name, doc, pageCount] of [
      [a1, 'single.pdf', pdf1, 1],
      [a5, 'five.pdf', pdf5, 5],
    ] as const) {
      const bytes = new Uint8Array(await doc.save());
      const storageKey = `studios/${studioId}/${session.sessionId}/${id}/${name}`;
      await ctx.storage.put(storageKey, bytes, 'application/pdf');
      await ctx.db.collection('photo_assets').insertOne({
        assetId: id,
        studioId,
        sessionId: session.sessionId,
        originalFilename: name,
        mimeType: 'application/pdf',
        fileSizeBytes: bytes.byteLength,
        pageCount,
        storageKey,
        createdAt: now,
      });
    }

    const base = {
      paperSize: 'A4',
      colorMode: 'black_and_white',
      sides: 'single_sided',
      orientation: 'portrait',
      scaling: 'fit_to_page',
      copies: 1,
    } as const;
    const emptyQuote = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${slug}/sessions/${session.sessionId}/quote`,
      headers: { 'x-session-token': token },
      payload: { items: [{ ...base, assetId: a5, pageSelection: '' }] },
    });
    expect(emptyQuote.statusCode).toBe(400);

    const singleQuote = await ctx.app.inject({
      method: 'POST',
      url: `/public/studios/${slug}/sessions/${session.sessionId}/quote`,
      headers: { 'x-session-token': token },
      payload: { items: [{ ...base, assetId: a1, pageSelection: 'all' }] },
    });
    expect(singleQuote.statusCode).toBe(200);
    expect(singleQuote.json().totalSheets).toBe(1);

    for (const [sel, expectedSheets] of [
      ['1', 1],
      ['1-3', 3],
      ['1,3,5', 3],
      ['all', 5],
    ] as const) {
      const q = await ctx.app.inject({
        method: 'POST',
        url: `/public/studios/${slug}/sessions/${session.sessionId}/quote`,
        headers: { 'x-session-token': token },
        payload: { items: [{ ...base, assetId: a5, pageSelection: sel }] },
      });
      expect(q.statusCode).toBe(200);
      expect(q.json().totalSheets).toBe(expectedSheets);
      expect(q.json().items[0].selectedPagesCount).toBe(expectedSheets);
    }
  });
});
