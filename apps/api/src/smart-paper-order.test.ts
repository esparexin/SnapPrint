import Fastify from 'fastify';
import { decodePDFRawStream, PDFArray, PDFDocument, PDFRawStream } from 'pdf-lib';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { DocumentPrintConfig, SmartPaperLayout } from '@snapprint/contracts';
import { composeSmartPaperPdf } from './smart-paper-composer.js';
import { buildSmartPaperQuote } from './smart-paper-order.js';
import { submitCustomerOrder } from './order-submission-helper.js';
import { createMockDb } from './mock-db.js';
import { MemoryStorageService } from './storage/storage-service.js';

const studioId = 'studio_smart_paper';
const sessionId = 'session_smart_paper_123456';
const sourceAssetId = 'asset_smart_paper_123456';

const config: DocumentPrintConfig = {
  assetId: sourceAssetId,
  paperSize: 'A4',
  colorMode: 'black_and_white',
  sides: 'single_sided',
  orientation: 'portrait',
  scaling: 'actual_size',
  pageSelection: 'all',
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
  sources: [{ assetId: sourceAssetId, pageSelection: 'all', copies: 1 }],
  placements: [
    {
      assetId: sourceAssetId,
      pageNumber: 1,
      sourceCopyNumber: 1,
      sheetNumber: 1,
      side: 'front',
      xMm: 0,
      yMm: 0,
      widthMm: 80,
      heightMm: 50,
      rotationDegrees: 0,
      dimensionsConfirmed: true,
    },
  ],
};

async function createFixture() {
  const { db, photoAssets, orders } = createMockDb();
  const storage = new MemoryStorageService();
  const buf = await sharp({
    create: { width: 160, height: 100, channels: 3, background: { r: 20, g: 120, b: 220 } },
  })
    .png()
    .toBuffer();
  const sourceBytes = new Uint8Array(buf);
  const key = `studios/${studioId}/sessions/${sessionId}/${sourceAssetId}/source.png`;
  photoAssets.push({
    assetId: sourceAssetId,
    studioId,
    sessionId,
    originalFilename: 'source.png',
    mimeType: 'image/png',
    fileSizeBytes: sourceBytes.byteLength,
    pageCount: 1,
    storageKey: key,
    createdAt: new Date(),
  });
  await storage.put(key, sourceBytes, 'image/png');
  return { db, photoAssets, orders, storage };
}

const orderBase = {
  orderId: 'order_smart_paper_123456',
  orderNumber: 'ORD-SP1234',
  studioId,
  sessionId,
  idempotencyKey: 'idem_smart_paper_123456',
  currency: 'INR' as const,
  status: 'submitted' as const,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
};

describe('Smart Paper order flow', () => {
  it('quotes and persists a composed PDF with its confirmed layout snapshot', async () => {
    const fixture = await createFixture();
    const quote = await buildSmartPaperQuote(
      fixture.db,
      studioId,
      [{ config, filename: 'source.png', mimeType: 'image/png', documentPageCount: 1 }],
      layout
    );
    expect(quote.totalSheets).toBe(1);
    expect(quote.totalAmountMinor).toBe(200);
    expect(quote.smartPaperLayout?.layoutHash).toMatch(/^[a-f0-9]{64}$/);

    const logger = Fastify({ logger: false });
    const order = await submitCustomerOrder(
      fixture.db,
      fixture.storage,
      logger.log,
      orderBase,
      [{ config, filename: 'source.png', mimeType: 'image/png', documentPageCount: 1 }],
      undefined,
      layout
    );
    expect(order.items).toHaveLength(1);
    expect(order.items[0]?.assetId).not.toBe(sourceAssetId);
    expect(order.smartPaperLayout?.layoutHash).toBe(quote.smartPaperLayout?.layoutHash);
    expect(fixture.orders).toHaveLength(1);
    expect(fixture.photoAssets).toHaveLength(2);
    const composedAsset = fixture.photoAssets.find((asset) => asset.assetId !== sourceAssetId);
    const composedBinary = await fixture.storage.get(composedAsset!.storageKey);
    expect(composedBinary).not.toBeNull();
    expect(
      await PDFDocument.load(composedBinary!.data).then((document) => document.getPageCount())
    ).toBe(1);
    await logger.close();
  });

  it('rejects layouts that omit selected source pages', async () => {
    const { db } = await createFixture();
    const badCfg = { ...config, pageSelection: '1-2' };
    await expect(
      buildSmartPaperQuote(
        db,
        studioId,
        [{ config: badCfg, filename: 'source.png', mimeType: 'image/png', documentPageCount: 2 }],
        layout
      )
    ).rejects.toMatchObject({ code: 'LAYOUT_SOURCE_MISMATCH', statusCode: 422 });
  });

  it('creates one stable, one-copy order item per whole-layout copy', async () => {
    const fixture = await createFixture();
    const copyLayout: SmartPaperLayout = {
      ...layout,
      copies: 2,
      sources: [{ assetId: sourceAssetId, pageSelection: 'all', copies: 2 }],
      placements: [
        { ...layout.placements[0]!, sourceCopyNumber: 1, xMm: 0 },
        { ...layout.placements[0]!, sourceCopyNumber: 2, xMm: 100 },
      ],
    };
    const copyConfig = { ...config, copies: 2 };
    const quote = await buildSmartPaperQuote(
      fixture.db,
      studioId,
      [{ config: copyConfig, filename: 'source.png', mimeType: 'image/png', documentPageCount: 1 }],
      copyLayout
    );
    expect(quote.items).toHaveLength(2);
    expect(quote.items.map((item) => item.copies)).toEqual([1, 1]);
    expect(new Set(quote.items.map((item) => item.itemId)).size).toBe(2);

    const logger = Fastify({ logger: false });
    const order = await submitCustomerOrder(
      fixture.db,
      fixture.storage,
      logger.log,
      { ...orderBase, orderId: 'order_smart_paper_copies_123' },
      [{ config: copyConfig, filename: 'source.png', mimeType: 'image/png', documentPageCount: 1 }],
      undefined,
      copyLayout
    );
    expect(order.items).toHaveLength(2);
    expect(order.items.map((item) => item.copies)).toEqual([1, 1]);
    expect(order.items.every((item) => /^[a-f0-9]{64}$/.test(item.outputHashSha256 ?? ''))).toBe(
      true
    );
    expect(new Set(order.items.map((item) => item.itemId)).size).toBe(2);
    expect(new Set(order.items.map((item) => item.assetId)).size).toBe(2);
    await logger.close();
  });

  it('removes the composed asset if order persistence fails', async () => {
    const fixture = await createFixture();
    const logger = Fastify({ logger: false });
    await expect(
      submitCustomerOrder(
        fixture.db,
        fixture.storage,
        logger.log,
        { ...orderBase, orderId: 'x' },
        [{ config, filename: 'source.png', mimeType: 'image/png', documentPageCount: 1 }],
        undefined,
        layout
      )
    ).rejects.toThrow();
    expect(fixture.orders).toHaveLength(0);
    expect(fixture.photoAssets).toHaveLength(1);
    expect(await fixture.storage.get(fixture.photoAssets[0]!.storageKey)).not.toBeNull();
    await logger.close();
  });

  it('rejects source assets outside the active private session', async () => {
    const fixture = await createFixture();
    fixture.photoAssets[0]!.sessionId = 'another_private_session';
    const logger = Fastify({ logger: false });
    await expect(
      submitCustomerOrder(
        fixture.db,
        fixture.storage,
        logger.log,
        orderBase,
        [{ config, filename: 'source.png', mimeType: 'image/png', documentPageCount: 1 }],
        undefined,
        layout
      )
    ).rejects.toMatchObject({ code: 'ASSET_NOT_FOUND', statusCode: 404 });
    expect(fixture.orders).toHaveLength(0);
    expect(fixture.photoAssets).toHaveLength(1);
    await logger.close();
  });

  it('composes 90-degree clockwise rotations in PDF coordinates matching CSS preview', async () => {
    const png = await sharp({
      create: { width: 100, height: 60, channels: 3, background: { r: 20, g: 120, b: 220 } },
    })
      .png()
      .toBuffer();
    const rotLayout: SmartPaperLayout = {
      ...layout,
      placements: [{ ...layout.placements[0]!, widthMm: 100, heightMm: 60, rotationDegrees: 90 }],
    };
    const pdfBytes = await composeSmartPaperPdf(
      rotLayout,
      new Map([[sourceAssetId, { mimeType: 'image/png', data: new Uint8Array(png) }]])
    );
    const pdfDoc = await PDFDocument.load(pdfBytes);
    const contents = pdfDoc.getPage(0).node.Contents();
    const ref = contents instanceof PDFArray ? contents.get(0) : contents;
    const stream = pdfDoc.context.lookup(ref) as PDFRawStream;
    const text = Buffer.from(decodePDFRawStream(stream).decode()).toString('utf8');
    // 90 deg CW in PDF (+y up) corresponds to origin (0, 841.89pt) + rotation CTM [0, -1, 1, 0, 0, 0]
    expect(text).toMatch(/1\s+0\s+0\s+1\s+0\s+841\.8\d+\s+cm/);
    expect(text).toMatch(/-?[\d.e-]+\s+-1\s+1\s+-?[\d.e-]+\s+0\s+0\s+cm/);
  });
});
