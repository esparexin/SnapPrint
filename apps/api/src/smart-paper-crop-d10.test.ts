import Fastify from 'fastify';
import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { DocumentPrintConfig, SmartPaperLayout } from '@snapprint/contracts';
import { DEFAULT_DOCUMENT_PRINT_RATES } from '@snapprint/domain';
import { buildSmartPaperQuote } from './smart-paper-order.js';
import { submitCustomerOrder } from './order-submission-helper.js';
import { composeSmartPaperPdf } from './smart-paper-composer.js';
import {
  cleanupExpiredOrphanPhotoAssets,
  isAssetSafeToDelete,
  purgeCompletedOrderAssets,
} from './repositories/photo-asset-cleanup.repository.js';
import { createMockDb } from './mock-db.js';
import { MemoryStorageService } from './storage/storage-service.js';

const studioId = 'studio_sp_crop_d10';
const sessionId = 'session_sp_crop_d10_1234';
const pdfId = 'asset_sp_crop_img0_12345';
const imgId = 'asset_sp_crop_img_123456';
const baseCfg: DocumentPrintConfig = {
  assetId: pdfId,
  paperSize: 'A4',
  colorMode: 'black_and_white',
  sides: 'single_sided',
  orientation: 'portrait',
  scaling: 'fit_to_page',
  pageSelection: '1',
  copies: 1,
};

describe('Smart Paper mixed rates, cropped card composition, audit event & D10 cleanup', () => {
  it('prices mixed-printer groups with representative rates, composes cropped 90-deg cards, logs event & purges safely', async () => {
    const { db, photoAssets } = createMockDb();
    const storage = new MemoryStorageService();
    const img0Bytes = new Uint8Array(
      await sharp({
        create: { width: 200, height: 280, channels: 3, background: { r: 200, g: 120, b: 10 } },
      })
        .png()
        .toBuffer()
    );
    const pdfKey = `studios/${studioId}/sessions/${sessionId}/${pdfId}/photo-bw.png`;
    await storage.put(pdfKey, img0Bytes, 'image/png');
    photoAssets.push({
      assetId: pdfId,
      studioId,
      sessionId,
      originalFilename: 'photo-bw.png',
      mimeType: 'image/png',
      fileSizeBytes: img0Bytes.byteLength,
      pageCount: 1,
      storageKey: pdfKey,
      createdAt: new Date(),
    });

    const pngBytes = new Uint8Array(
      await sharp({
        create: { width: 200, height: 120, channels: 3, background: { r: 10, g: 120, b: 220 } },
      })
        .png()
        .toBuffer()
    );
    const imgKey = `studios/${studioId}/sessions/${sessionId}/${imgId}/card.png`;
    await storage.put(imgKey, pngBytes, 'image/png');
    photoAssets.push({
      assetId: imgId,
      studioId,
      sessionId,
      originalFilename: 'card.png',
      mimeType: 'image/png',
      fileSizeBytes: pngBytes.byteLength,
      pageCount: 1,
      storageKey: imgKey,
      createdAt: new Date(),
    });

    const mixedLayout: SmartPaperLayout = {
      version: 1,
      paperSize: 'A4',
      paperWidthMm: 210,
      paperHeightMm: 297,
      colorMode: 'black_and_white',
      sides: 'single_sided',
      copies: 1,
      sources: [
        { assetId: pdfId, pageSelection: '1', copies: 1, groupId: 'g1' },
        { assetId: imgId, pageSelection: '1', copies: 1, groupId: 'g2' },
      ],
      groups: [
        {
          groupId: 'g1',
          paperSize: 'A4',
          paperWidthMm: 210,
          paperHeightMm: 297,
          colorMode: 'black_and_white',
          sides: 'single_sided',
          sourceAssetIds: [pdfId],
        },
        {
          groupId: 'g2',
          paperSize: 'A4',
          paperWidthMm: 210,
          paperHeightMm: 297,
          colorMode: 'color',
          sides: 'single_sided',
          sourceAssetIds: [imgId],
        },
      ],
      placements: [
        {
          assetId: pdfId,
          pageNumber: 1,
          sourceCopyNumber: 1,
          sheetNumber: 1,
          side: 'front',
          xMm: 0,
          yMm: 0,
          widthMm: 210,
          heightMm: 297,
          rotationDegrees: 0,
          groupId: 'g1',
        },
        {
          assetId: imgId,
          pageNumber: 1,
          sourceCopyNumber: 1,
          sheetNumber: 1,
          side: 'front',
          xMm: 10,
          yMm: 10,
          widthMm: 85.6,
          heightMm: 53.98,
          rotationDegrees: 90,
          frameMode: 'standard_card',
          crop: { xRatio: 0.1, yRatio: 0.1, widthRatio: 0.8, heightRatio: 0.8 },
          groupId: 'g2',
        },
      ],
    };

    const g1Rates = {
      ...DEFAULT_DOCUMENT_PRINT_RATES,
      A4: {
        ...DEFAULT_DOCUMENT_PRINT_RATES.A4,
        black_and_white: { singleSidedMinor: 250, doubleSidedMinor: 400 },
      },
    };
    const g2Rates = {
      ...DEFAULT_DOCUMENT_PRINT_RATES,
      A4: {
        ...DEFAULT_DOCUMENT_PRINT_RATES.A4,
        color: { singleSidedMinor: 900, doubleSidedMinor: 1600 },
      },
    };
    const items = [
      {
        config: baseCfg,
        filename: 'photo-bw.png',
        mimeType: 'image/png' as const,
        documentPageCount: 1,
        rates: g1Rates,
      },
      {
        config: { ...baseCfg, assetId: imgId, colorMode: 'color' as const },
        filename: 'card.png',
        mimeType: 'image/png' as const,
        documentPageCount: 1,
        rates: g2Rates,
      },
    ];
    const quote = await buildSmartPaperQuote(db, studioId, items, mixedLayout);
    expect(quote.items.map((i) => i.subtotalMinor)).toEqual([250, 900]);
    expect(quote.totalAmountMinor).toBe(1150);

    const composed = await composeSmartPaperPdf(
      { ...mixedLayout, groups: undefined, placements: [mixedLayout.placements[1]!] },
      new Map([[imgId, { mimeType: 'image/png', data: pngBytes }]])
    );
    expect(await PDFDocument.load(composed).then((d) => d.getPageCount())).toBe(1);

    const logger = Fastify({ logger: false });
    const order = await submitCustomerOrder(
      db,
      storage,
      logger.log,
      {
        orderId: 'order_mixed_rates_1234',
        orderNumber: 'ORD-MR1',
        studioId,
        sessionId,
        idempotencyKey: 'idem_mr_1',
        currency: 'INR',
        status: 'submitted',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      items,
      undefined,
      mixedLayout
    );
    expect(order.events.some((e) => e.action === 'smart_paper_layout_confirmed')).toBe(true);
    expect(await isAssetSafeToDelete(db, studioId, pdfId)).toBe(false);
    expect(await isAssetSafeToDelete(db, studioId, imgId)).toBe(false);

    const orphanKey = `studios/${studioId}/sessions/expired_sess_1234/asset_orphan_123456/orphan.png`;
    await storage.put(orphanKey, pngBytes, 'image/png');
    photoAssets.push({
      assetId: 'asset_orphan_123456',
      studioId,
      sessionId: 'expired_sess_1234',
      originalFilename: 'orphan.png',
      mimeType: 'image/png',
      fileSizeBytes: pngBytes.byteLength,
      pageCount: 1,
      storageKey: orphanKey,
      createdAt: new Date(Date.now() - 180 * 60_000),
    });
    expect(await cleanupExpiredOrphanPhotoAssets(db, storage, studioId)).toBe(1);
    expect(await storage.get(orphanKey)).toBeNull();
    expect(await storage.get(imgKey)).not.toBeNull();

    // Post-handover purge deletes composed & source assets once all items on completed order are purged
    await db.collection('orders').updateOne(
      { orderId: order.orderId },
      {
        $set: {
          status: 'completed',
          items: order.items.map((it) => ({ ...it, isDeleted: true })),
        },
      }
    );
    await purgeCompletedOrderAssets(
      db,
      storage,
      studioId,
      sessionId,
      order.orderId,
      order.items[0]!.assetId,
      mixedLayout.sources,
      true
    );
    expect(await storage.get(imgKey)).toBeNull();
    expect(await storage.get(pdfKey)).toBeNull();
    await logger.close();
  });
});
