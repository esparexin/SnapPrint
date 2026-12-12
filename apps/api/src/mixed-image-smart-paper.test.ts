import type { DocumentPrintConfig, SmartPaperLayout } from '@snapprint/contracts';
import { isCompatibleSmartPaperOrder, isCompatibleSmartPaperQuote } from '@snapprint/domain';
import { PDFDict, PDFDocument, PDFName } from 'pdf-lib';
import { afterEach, describe, expect, it } from 'vitest';
import { setupMixedImageOrder, studioId } from './mixed-image-smart-paper-fixture.js';
import { autoDispatchOrderPrintJobs } from './repositories/printer.repository.js';

let ctx: Awaited<ReturnType<typeof setupMixedImageOrder>>['ctx'];
afterEach(async () => ctx?.app.close());

function config(assetId: string): DocumentPrintConfig {
  return {
    assetId,
    paperSize: 'A4',
    colorMode: 'color',
    sides: 'single_sided',
    orientation: 'portrait',
    scaling: 'fit_to_page',
    copies: 1,
    pageSelection: 'all',
  };
}

function layoutFor(...ids: string[]): SmartPaperLayout {
  return {
    version: 1,
    paperSize: 'A4',
    paperWidthMm: 210,
    paperHeightMm: 297,
    colorMode: 'color',
    sides: 'single_sided',
    copies: 1,
    sources: ids.map((assetId) => ({ assetId, copies: 1, pageSelection: 'all' })),
    placements: ids.map((assetId, index) => ({
      assetId,
      sheetNumber: 1,
      pageNumber: 1,
      sourceCopyNumber: 1,
      side: 'front',
      xMm: 12 + index * 87,
      yMm: 20,
      widthMm: 75,
      heightMm: 65,
      rotationDegrees: 90,
      crop: { xRatio: 0.1, yRatio: 0, widthRatio: 0.8, heightRatio: 1 },
    })),
  };
}

describe('mixed edited and standalone image orders', () => {
  it.each([1, 2])(
    'composes %i edited image(s) onto one sheet and prints the standalone Landscape image',
    async (editedCount) => {
      const { call, upload, ctx: testApp } = await setupMixedImageOrder();
      ctx = testApp;
      const standalone = await upload('standalone.png');
      const edited = [];
      for (let index = 0; index < editedCount; index++)
        edited.push(await upload(`edited-${index}.png`));
      const editedIds = edited.map(({ assetId }) => assetId);
      const smartPaperLayout = layoutFor(...editedIds);
      const duplex = editedCount === 2;
      const independent = {
        ...config(standalone.assetId),
        orientation: 'landscape',
        sides: duplex ? 'double_sided' : 'single_sided',
        colorMode: 'black_and_white',
        copies: 2,
      };
      const items = [independent, ...editedIds.map(config)];

      const quoteResponse = await call('quote', { items, smartPaperLayout });
      expect(quoteResponse.statusCode).toBe(200);
      const quote = quoteResponse.json();
      expect(isCompatibleSmartPaperQuote(smartPaperLayout, quote)).toBe(true);
      expect(quote).toMatchObject({
        totalSheets: 3,
        totalAmountMinor: 900,
        items: [
          { assetId: editedIds[0], sheetsCount: 1, copies: 1, subtotalMinor: 500 },
          { ...independent, sheetsCount: 1, subtotalMinor: 400 },
        ],
      });
      expect(quote.items[0].smartPaperLayoutHash).toBe(quote.smartPaperLayout.layoutHash);
      expect(quote.items[1].smartPaperLayoutHash).toBeUndefined();

      const payload = { items, smartPaperLayout, idempotencyKey: 'idem_mixed_images_01' };
      const orderResponse = await call('orders', payload);
      expect(orderResponse.statusCode).toBe(201);
      const order = orderResponse.json();
      expect(isCompatibleSmartPaperOrder(smartPaperLayout, order)).toBe(true);
      expect(order).toMatchObject({
        totalSheets: 3,
        totalAmountMinor: 900,
        items: [
          {
            itemId: quote.items[0].itemId,
            smartPaperLayoutHash: quote.smartPaperLayout.layoutHash,
          },
          independent,
        ],
      });
      const composedId = order.items[0].assetId;
      expect(editedIds).not.toContain(composedId);
      const generated = ctx.photoAssets.find((asset) => asset.assetId === composedId)!;
      expect(generated.mimeType).toBe('application/pdf');
      const output = await ctx.storage.get(generated.storageKey);
      const pdf = await PDFDocument.load(output!.data);
      expect(pdf.getPageCount()).toBe(1);
      expect(pdf.getPage(0).getWidth()).toBeCloseTo((210 * 72) / 25.4);
      const images = pdf.getPage(0).node.Resources()!.lookup(PDFName.of('XObject'), PDFDict);
      expect(images.keys()).toHaveLength(editedCount);
      const replay = await call('orders', payload);
      expect(replay.json().orderId).toBe(order.orderId);
      expect(replay.json().items).toEqual(order.items);

      await ctx.db
        .collection('orders')
        .updateOne({ studioId, orderId: order.orderId }, { $set: { paymentStatus: 'PAID' } });
      const dispatch = () => autoDispatchOrderPrintJobs(ctx.db, studioId, order.orderId);
      const jobs = await dispatch();
      expect(jobs).toHaveLength(2);
      expect(jobs.find((job) => job.assetId === composedId)).toMatchObject({
        isPrecomposedOutput: true,
        orientation: 'portrait',
        copies: 1,
        colorMode: 'color',
        sides: 'single',
      });
      const standaloneJob = jobs.find((job) => job.assetId === standalone.assetId);
      expect(standaloneJob).toMatchObject({
        orientation: 'landscape',
        copies: 2,
        paperSize: 'A4',
        colorMode: 'bw',
        sides: duplex ? 'double' : 'single',
      });
      expect(standaloneJob?.isPrecomposedOutput).toBeUndefined();
      expect(jobs.some((job) => editedIds.includes(job.assetId))).toBe(false);
      expect((await dispatch()).map((job) => job.jobId).sort()).toEqual(
        jobs.map((job) => job.jobId).sort()
      );
    }
  );

  it('keeps source membership, placement and session ownership validation for quote and order', async () => {
    const session = await setupMixedImageOrder();
    ctx = session.ctx;
    const a = (await session.upload('edited.png')).assetId;
    const b = (await session.upload('standalone.png')).assetId;
    const foreign = (await (await session.anotherSession()).upload('foreign.png')).assetId;
    const valid = layoutFor(a);

    for (const { items, layout, status, code } of [
      {
        items: [config(a), config(a), config(b)],
        layout: valid,
        status: 422,
        code: 'LAYOUT_SOURCE_MISMATCH',
      },
      { items: [config(b)], layout: valid, status: 422, code: 'LAYOUT_SOURCE_MISMATCH' },
      {
        items: [config(a), config(b)],
        layout: { ...valid, sources: [...valid.sources, ...valid.sources] },
        status: 400,
        code: 'INVALID_LAYOUT',
      },
      {
        items: [config(a), config(b)],
        layout: { ...valid, placements: [{ ...valid.placements[0]!, assetId: b }] },
        status: 400,
        code: 'INVALID_LAYOUT',
      },
      {
        items: [{ ...config(a), copies: 2 }, config(b)],
        layout: valid,
        status: 422,
        code: 'LAYOUT_SOURCE_MISMATCH',
      },
      {
        items: [config(a), config(b), config(foreign)],
        layout: layoutFor(foreign),
        status: 404,
        code: 'ASSET_NOT_FOUND',
      },
    ]) {
      for (const endpoint of ['quote', 'orders'] as const) {
        const response = await session.call(endpoint, {
          items,
          smartPaperLayout: layout,
          idempotencyKey: 'idem_invalid_mixed_001',
        });
        expect(response.statusCode, JSON.stringify(response.json())).toBe(status);
        expect(response.json().code).toBe(code);
      }
    }
  });
});
