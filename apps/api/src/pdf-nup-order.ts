import { createHash, randomUUID } from 'node:crypto';
import type { FastifyBaseLogger } from 'fastify';
import type { Db } from 'mongodb';
import type {
  PhotoAsset,
  PrintableMarginsMm,
  QuoteItemBreakdown,
  QuoteResponse,
} from '@snapprint/contracts';
import { createPhotoAssetRecord } from './repositories/photo-asset.repository.js';
import {
  buildAssetStorageKey,
  discardRetainedAsset,
  writeRetainedAsset,
} from './retained-asset-storage.js';
import { composeNUpPdf } from './pdf-nup-composer.js';
import { SmartPaperOrderError } from './smart-paper-order-validation.js';
import type { StorageService } from './storage/storage-service.js';

export interface AdmittedNUpSource {
  config: { assetId: string; pagesPerSheet?: 1 | 2 | 3 | 4 };
  asset?: PhotoAsset;
  paperDimensionsMm?: { widthMm: number; heightMm: number };
  printableMarginsMm?: PrintableMarginsMm;
}

export async function composeNUpQuoteItems(params: {
  db: Db;
  storage: StorageService;
  log: FastifyBaseLogger;
  studioId: string;
  sessionId: string;
  quote: QuoteResponse;
  admittedItems: readonly AdmittedNUpSource[];
  assertLease?: () => Promise<void>;
}): Promise<{ items: QuoteItemBreakdown[]; createdAssets: PhotoAsset[] }> {
  const { db, storage, log, studioId, sessionId, quote, admittedItems, assertLease } = params;
  const createdAssets: PhotoAsset[] = [];
  const admittedByAsset = new Map(admittedItems.map((it) => [it.config.assetId, it]));

  try {
    const mappedItems: QuoteItemBreakdown[] = [];
    for (const item of quote.items) {
      const perSheet = item.pagesPerSheet ?? 1;
      if (item.smartPaperLayoutHash || perSheet <= 1) {
        mappedItems.push(item);
        continue;
      }
      const admitted = admittedByAsset.get(item.assetId);
      const sourceAsset = admitted?.asset;
      if (!sourceAsset) {
        throw new SmartPaperOrderError(404, 'ASSET_NOT_FOUND', 'Source PDF asset not found.');
      }
      await assertLease?.();
      const binary = await storage.get(sourceAsset.storageKey);
      if (!binary) {
        throw new SmartPaperOrderError(
          404,
          'FILE_NOT_FOUND',
          'A source PDF file is missing from storage.'
        );
      }
      const paper = admitted.paperDimensionsMm ?? { widthMm: 210, heightMm: 297 };
      const composed = await composeNUpPdf({
        sourcePdfBytes: binary.data,
        pageSelection: item.pageSelection,
        documentPageCount: item.documentPageCount,
        pagesPerSheet: perSheet,
        requestedOrientation: item.orientation,
        basePaperWidthMm: paper.widthMm,
        basePaperHeightMm: paper.heightMm,
        portraitMargins: admitted.printableMarginsMm,
      }).catch((err: unknown) => {
        throw new SmartPaperOrderError(
          422,
          'COMPOSITION_FAILED',
          err instanceof Error ? err.message : 'Unable to compose multi-page sheet PDF.'
        );
      });

      const contentHashSha256 = createHash('sha256').update(composed.pdf).digest('hex');
      const outputAssetId = randomUUID();
      const outputAsset: PhotoAsset = {
        assetId: outputAssetId,
        studioId,
        sessionId,
        originalFilename: item.filename,
        mimeType: 'application/pdf',
        fileSizeBytes: composed.pdf.byteLength,
        pageCount: composed.faceCount,
        storageKey: buildAssetStorageKey(
          storage,
          studioId,
          sessionId,
          outputAssetId,
          'nup-layout.pdf'
        ),
        createdAt: new Date().toISOString(),
      };
      await assertLease?.();
      await createPhotoAssetRecord(db, outputAsset, { smartPaperOutput: true });
      createdAssets.push(outputAsset);
      await writeRetainedAsset(storage, outputAsset, composed.pdf);

      mappedItems.push({
        ...item,
        assetId: outputAssetId,
        orientation: composed.orientation,
        scaling: 'fit_to_page',
        outputHashSha256: contentHashSha256,
      });
    }
    return { items: mappedItems, createdAssets };
  } catch (error) {
    for (const asset of createdAssets) {
      await discardRetainedAsset(db, storage, asset, log);
    }
    throw error;
  }
}

export async function discardComposedNUpAssets(
  db: Db,
  storage: StorageService,
  assets: readonly PhotoAsset[],
  log: FastifyBaseLogger
): Promise<void> {
  for (const asset of assets) {
    await discardRetainedAsset(db, storage, asset, log);
  }
}
