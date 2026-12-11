import Fastify from 'fastify';
import { degrees, PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { SmartPaperLayout } from '@snapprint/contracts';
import { composeSmartPaperPdf } from './smart-paper-composer.js';
import { submitCustomerOrder } from './order-submission-helper.js';
import { createMockDb } from './mock-db.js';
import { MemoryStorageService } from './storage/storage-service.js';

const studioId = 'studio_mixed_smart_paper';
const sessionId = 'session_mixed_smart_paper';

async function createPngAsset(
  photoAssets: ReturnType<typeof createMockDb>['photoAssets'],
  storage: MemoryStorageService,
  assetId: string,
  filename: string
) {
  const bytes = new Uint8Array(
    await sharp({
      create: { width: 210, height: 297, channels: 3, background: { r: 20, g: 120, b: 220 } },
    })
      .png()
      .toBuffer()
  );
  const storageKey = `studios/${studioId}/sessions/${sessionId}/${assetId}/${filename}`;
  await storage.put(storageKey, bytes, 'image/png');
  photoAssets.push({
    assetId,
    studioId,
    sessionId,
    originalFilename: filename,
    mimeType: 'image/png',
    fileSizeBytes: bytes.byteLength,
    pageCount: 1,
    storageKey,
    createdAt: new Date(),
  });
}

describe('Smart Paper mixed-group composition', () => {
  it('creates separate complete PDFs for copy and compatible group', async () => {
    const fixture = createMockDb();
    const storage = new MemoryStorageService();
    const bwAsset = 'asset_mixed_smart_paper_bw';
    const colorAsset = 'asset_mixed_smart_paper_color';
    await createPngAsset(fixture.photoAssets, storage, bwAsset, 'bw.png');
    await createPngAsset(fixture.photoAssets, storage, colorAsset, 'color.png');

    const bwGroup = {
      groupId: 'group_A4_bw',
      paperSize: 'A4' as const,
      paperWidthMm: 210,
      paperHeightMm: 297,
      colorMode: 'black_and_white' as const,
      sides: 'single_sided' as const,
      sourceAssetIds: [bwAsset],
    };
    const colorGroup = {
      groupId: 'group_A4_color',
      paperSize: 'A4' as const,
      paperWidthMm: 210,
      paperHeightMm: 297,
      colorMode: 'color' as const,
      sides: 'double_sided' as const,
      sourceAssetIds: [colorAsset],
    };
    const layout: SmartPaperLayout = {
      version: 1,
      paperSize: 'A4',
      paperWidthMm: 210,
      paperHeightMm: 297,
      colorMode: 'black_and_white',
      sides: 'single_sided',
      copies: 2,
      sources: [
        { assetId: bwAsset, pageSelection: '1', copies: 1, groupId: bwGroup.groupId },
        { assetId: colorAsset, pageSelection: '1', copies: 1, groupId: colorGroup.groupId },
      ],
      groups: [bwGroup, colorGroup],
      placements: [
        {
          assetId: bwAsset,
          pageNumber: 1,
          sourceCopyNumber: 1,
          sheetNumber: 1,
          side: 'front',
          xMm: 0,
          yMm: 0,
          widthMm: 210,
          heightMm: 297,
          rotationDegrees: 0,
          dimensionsConfirmed: true,
          groupId: bwGroup.groupId,
        },
        {
          assetId: colorAsset,
          pageNumber: 1,
          sourceCopyNumber: 1,
          sheetNumber: 1,
          side: 'front',
          xMm: 0,
          yMm: 0,
          widthMm: 210,
          heightMm: 297,
          rotationDegrees: 0,
          dimensionsConfirmed: true,
          groupId: colorGroup.groupId,
        },
      ],
    };
    const logger = Fastify({ logger: false });
    const order = await submitCustomerOrder(
      fixture.db,
      storage,
      logger.log,
      {
        orderId: 'order_mixed_smart_paper',
        orderNumber: 'ORD-MIXED',
        studioId,
        sessionId,
        idempotencyKey: 'idem_mixed_smart_paper',
        currency: 'INR',
        status: 'submitted',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      [
        {
          config: {
            assetId: bwAsset,
            paperSize: 'A4',
            colorMode: 'black_and_white',
            sides: 'single_sided',
            orientation: 'portrait',
            scaling: 'fit_to_page',
            pageSelection: '1',
            copies: 1,
          },
          filename: 'bw.png',
          mimeType: 'image/png',
          documentPageCount: 1,
        },
        {
          config: {
            assetId: colorAsset,
            paperSize: 'A4',
            colorMode: 'color',
            sides: 'double_sided',
            orientation: 'portrait',
            scaling: 'fit_to_page',
            pageSelection: '1',
            copies: 1,
          },
          filename: 'color.png',
          mimeType: 'image/png',
          documentPageCount: 1,
        },
      ],
      undefined,
      layout
    );

    expect(order.items).toHaveLength(4);
    expect(order.items.map((item) => item.copies)).toEqual([1, 1, 1, 1]);
    expect(order.items.every((item) => /^[a-f0-9]{64}$/.test(item.outputHashSha256 ?? ''))).toBe(
      true
    );
    expect(new Set(order.items.map((item) => item.itemId)).size).toBe(4);
    expect(fixture.photoAssets).toHaveLength(6);
    await logger.close();
  });

  it('transforms visual normalized crops accurately for PDFs with intrinsic /Rotate 90', async () => {
    const src = await PDFDocument.create();
    const p = src.addPage([200, 400]);
    p.setRotation(degrees(90));
    p.drawText('Rotated PDF Sample', { x: 20, y: 200 });
    const pdfBytes = new Uint8Array(await src.save());
    const assetId = 'asset_rotated_pdf_01';
    const layout: SmartPaperLayout = {
      version: 1,
      paperSize: 'A4',
      paperWidthMm: 210,
      paperHeightMm: 297,
      colorMode: 'color',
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
          xMm: 10,
          yMm: 10,
          widthMm: 160,
          heightMm: 60,
          rotationDegrees: 0,
          // Visual display is 400x200; u in [0.5, 0.9] -> unrotated y in [100, 180]? No: u in [0.5,0.9] -> ny0=0.1, ny1=0.5 -> bottom=200, top=360
          crop: { xRatio: 0.5, yRatio: 0.25, widthRatio: 0.4, heightRatio: 0.3 },
          dimensionsConfirmed: true,
        },
      ],
    };
    const composed = await composeSmartPaperPdf(
      layout,
      new Map([[assetId, { mimeType: 'application/pdf', data: pdfBytes }]])
    );
    const outDoc = await PDFDocument.load(composed);
    expect(outDoc.getPageCount()).toBe(1);
    const xObjs = outDoc.context.enumerateIndirectObjects().filter(([, obj]) => {
      const s = String(obj);
      return s.includes('/Subtype /Form') && s.includes('/BBox');
    });
    expect(xObjs.length).toBeGreaterThanOrEqual(1);
    const formText = String(xObjs[0]![1]);
    // Visual v in [0.25, 0.55] maps to left=50, right=110 (width=60); visual u in [0.5, 0.9] maps to bottom=200, top=360 (height=160)
    expect(formText).toContain('50');
    expect(formText).toContain('110');
    expect(formText).toContain('200');
    expect(formText).toContain('360');
  });
});
