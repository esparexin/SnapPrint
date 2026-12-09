import Fastify from 'fastify';
import { PDFDocument } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { SmartPaperLayout } from '@snapprint/contracts';
import { submitCustomerOrder } from './order-submission-helper.js';
import { createMockDb } from './mock-db.js';
import { MemoryStorageService } from './storage/storage-service.js';

const studioId = 'studio_mixed_smart_paper';
const sessionId = 'session_mixed_smart_paper';

async function createPdfAsset(
  photoAssets: ReturnType<typeof createMockDb>['photoAssets'],
  storage: MemoryStorageService,
  assetId: string,
  filename: string
) {
  const source = await PDFDocument.create();
  source.addPage([210, 297]);
  const bytes = new Uint8Array(await source.save());
  const storageKey = `studios/${studioId}/sessions/${sessionId}/${assetId}/${filename}`;
  await storage.put(storageKey, bytes, 'application/pdf');
  photoAssets.push({
    assetId,
    studioId,
    sessionId,
    originalFilename: filename,
    mimeType: 'application/pdf',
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
    await createPdfAsset(fixture.photoAssets, storage, bwAsset, 'bw.pdf');
    await createPdfAsset(fixture.photoAssets, storage, colorAsset, 'color.pdf');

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
          filename: 'bw.pdf',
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
          filename: 'color.pdf',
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
});
