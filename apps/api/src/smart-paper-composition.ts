import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { OrderRecordInput, PhotoAsset, SmartPaperLayout } from '@snapprint/contracts';
import {
  buildPrivateStorageKey,
  classifyUploadWorkflow,
  getSmartPaperPrintablePageCount,
  resolveSmartPaperOutputGroups,
  validateSmartPaperLayout,
} from '@snapprint/domain';
import { Db } from 'mongodb';
import type { FastifyBaseLogger } from 'fastify';
import {
  createPhotoAssetRecord,
  deletePhotoAssetRecord,
  findPhotoAssetsByIds,
} from './repositories/photo-asset.repository.js';
import type { StorageService } from './storage/storage-service.js';
import { composeSmartPaperPdf } from './smart-paper-composer.js';
import { SmartPaperOrderError } from './smart-paper-order-validation.js';

export async function composeAndStoreSmartPaperAssets(
  db: Db,
  storage: StorageService,
  studioId: string,
  sessionId: string,
  layout: SmartPaperLayout,
  log: FastifyBaseLogger
): Promise<Array<{ asset: PhotoAsset; contentHashSha256: string }>> {
  const assetIds = Array.from(new Set(layout.placements.map((placement) => placement.assetId)));
  const assets = await findPhotoAssetsByIds(db, studioId, sessionId, assetIds);
  if (assetIds.some((assetId) => !assets.has(assetId))) {
    throw new SmartPaperOrderError(
      404,
      'ASSET_NOT_FOUND',
      'A source document was not found in this session.'
    );
  }

  const pageCounts = new Map(
    Array.from(assets.values()).map((asset) => [asset.assetId, asset.pageCount ?? 1])
  );
  const workflowKinds = new Map(
    Array.from(assets.values()).map((asset) => [
      asset.assetId,
      classifyUploadWorkflow(asset.originalFilename, asset.mimeType) ?? 'document',
    ])
  );
  const validation = validateSmartPaperLayout(layout, pageCounts, workflowKinds);
  if (!validation.valid) {
    throw new SmartPaperOrderError(400, 'INVALID_LAYOUT', validation.errors[0]!.message);
  }

  const sources = new Map<string, { mimeType: string; data: Uint8Array }>();
  for (const assetId of assetIds) {
    const asset = assets.get(assetId)!;
    const binary = await storage.get(asset.storageKey);
    if (!binary) {
      throw new SmartPaperOrderError(
        404,
        'FILE_NOT_FOUND',
        'A source file is missing from storage.'
      );
    }
    sources.set(assetId, { mimeType: asset.mimeType, data: binary.data });
  }

  const oneCopyLayout = { ...validation.layout, copies: 1 };
  const groups = resolveSmartPaperOutputGroups(oneCopyLayout);
  const created: Array<{ asset: PhotoAsset; contentHashSha256: string }> = [];
  try {
    for (let copyIndex = 0; copyIndex < validation.layout.copies; copyIndex++) {
      for (let groupIndex = 0; groupIndex < groups.length; groupIndex++) {
        const group = groups[groupIndex]!;
        const groupLayout: SmartPaperLayout = {
          ...oneCopyLayout,
          groups: undefined,
          paperSize: group.paperSize,
          paperWidthMm: group.paperWidthMm,
          paperHeightMm: group.paperHeightMm,
          colorMode: group.colorMode,
          sides: group.sides,
          placements: group.placements,
          sources: oneCopyLayout.sources.filter((source) =>
            group.sourceAssetIds.includes(source.assetId)
          ),
        };
        let pdf: Uint8Array;
        try {
          pdf = await composeSmartPaperPdf(groupLayout, sources);
        } catch (error) {
          throw new SmartPaperOrderError(
            422,
            'COMPOSITION_FAILED',
            error instanceof Error ? error.message : 'Unable to compose Smart Paper PDF.'
          );
        }
        const assetId = randomUUID();
        const storageKey = buildPrivateStorageKey(
          studioId,
          sessionId,
          assetId,
          'smart-paper-layout.pdf'
        );
        const asset: PhotoAsset = {
          assetId,
          studioId,
          sessionId,
          originalFilename: `Smart Paper Layout — Copy ${copyIndex + 1} — Group ${groupIndex + 1}.pdf`,
          mimeType: 'application/pdf',
          fileSizeBytes: pdf.byteLength,
          pageCount: getSmartPaperPrintablePageCount(groupLayout),
          storageKey,
          createdAt: new Date().toISOString(),
        };
        try {
          await storage.put(storageKey, pdf, 'application/pdf');
          await createPhotoAssetRecord(db, asset);
        } catch (error) {
          await removeComposedSmartPaperAsset(db, storage, asset, log);
          throw error;
        }
        created.push({
          asset,
          contentHashSha256: createHash('sha256').update(pdf).digest('hex'),
        });
      }
    }
    return created;
  } catch (error) {
    for (const output of created) {
      await removeComposedSmartPaperAsset(db, storage, output.asset, log);
    }
    throw error;
  }
}

async function removePartialFile(
  storage: StorageService,
  storageKey: string,
  studioId: string,
  sessionId: string,
  assetId: string,
  log: FastifyBaseLogger
): Promise<void> {
  try {
    const deleted = await storage.delete(storageKey);
    if (!deleted)
      log.error({ studioId, sessionId, assetId }, 'Failed to remove partial Smart Paper file');
  } catch (error) {
    log.error(
      { err: error, studioId, sessionId, assetId },
      'Failed to clean up partial Smart Paper file'
    );
  }
}

export async function removeComposedSmartPaperAsset(
  db: Db,
  storage: StorageService,
  asset: PhotoAsset,
  log: FastifyBaseLogger
): Promise<void> {
  try {
    await deletePhotoAssetRecord(db, asset.studioId, asset.sessionId, asset.assetId);
  } catch (error) {
    log.error(
      { err: error, assetId: asset.assetId },
      'Failed to remove composed Smart Paper record'
    );
  }
  await removePartialFile(
    storage,
    asset.storageKey,
    asset.studioId,
    asset.sessionId,
    asset.assetId,
    log
  );
}

export async function persistComposedSmartPaperOrder(params: {
  db: Db;
  storage: StorageService;
  log: FastifyBaseLogger;
  order: Omit<OrderRecordInput, 'items' | 'totalSheets' | 'totalAmountMinor' | 'smartPaperLayout'>;
  quote: {
    items: OrderRecordInput['items'];
    totalSheets: number;
    totalAmountMinor: number;
    smartPaperLayout?: OrderRecordInput['smartPaperLayout'];
  };
  layout: SmartPaperLayout;
  persist: (
    record: OrderRecordInput
  ) => Promise<{ order: import('@snapprint/contracts').OrderRecord; created: boolean }>;
}): Promise<{ order: import('@snapprint/contracts').OrderRecord; created: boolean }> {
  const { db, storage, log, order, quote, layout, persist } = params;
  const outputs = await composeAndStoreSmartPaperAssets(
    db,
    storage,
    order.studioId,
    order.sessionId,
    layout,
    log
  );
  try {
    let outputCursor = 0;
    const mappedItems = quote.items.map((item) => {
      if (!item.smartPaperLayoutHash) return item;
      const output = outputs[outputCursor++];
      if (!output) throw new Error('Smart Paper output count does not match the quote.');
      return {
        ...item,
        assetId: output.asset.assetId,
        filename: output.asset.originalFilename,
        outputHashSha256: output.contentHashSha256,
      };
    });
    if (outputCursor !== outputs.length) {
      throw new Error('Smart Paper output count does not match the quote.');
    }
    return await persist({
      ...order,
      items: mappedItems,
      totalSheets: quote.totalSheets,
      totalAmountMinor: quote.totalAmountMinor,
      smartPaperLayout: quote.smartPaperLayout,
      events: [
        ...(order.events ?? []),
        {
          eventId: `evt_sp_${Date.now()}_${randomBytes(4).toString('hex')}`,
          fromStatus: order.status,
          toStatus: order.status,
          timestamp: order.createdAt,
          action: 'smart_paper_layout_confirmed',
          reason: `Confirmed Smart Paper layout ${quote.smartPaperLayout!.layoutHash.slice(0, 12)}`,
        },
      ],
    });
  } catch (error) {
    for (const output of outputs) {
      await removeComposedSmartPaperAsset(db, storage, output.asset, log);
    }
    throw error;
  }
}
