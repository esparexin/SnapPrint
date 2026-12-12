import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { OrderRecordInput, PhotoAsset, SmartPaperLayout } from '@snapprint/contracts';
import {
  classifyUploadWorkflow,
  getSmartPaperPrintablePageCount,
  resolveSmartPaperOutputGroups,
  validateSmartPaperLayout,
} from '@snapprint/domain';
import { Db } from 'mongodb';
import type { FastifyBaseLogger } from 'fastify';
import {
  createPhotoAssetRecord,
  findPhotoAssetsByIds,
} from './repositories/photo-asset.repository.js';
import {
  buildAssetStorageKey,
  discardRetainedAsset,
  writeRetainedAsset,
} from './retained-asset-storage.js';
import { measureStorefront } from './storefront-performance.js';
import { findOrderById } from './repositories/order.repository.js';
import type { StorageService } from './storage/storage-service.js';
import { composeSmartPaperPdf } from './smart-paper-composer.js';
import { SmartPaperOrderError } from './smart-paper-order-validation.js';

export async function composeAndStoreSmartPaperAssets(
  db: Db,
  storage: StorageService,
  studioId: string,
  sessionId: string,
  layout: SmartPaperLayout,
  log: FastifyBaseLogger,
  assertLease?: () => Promise<void>,
  admittedAssets?: readonly PhotoAsset[]
): Promise<Array<{ asset: PhotoAsset; contentHashSha256: string }>> {
  const assetIds = Array.from(new Set(layout.placements.map((placement) => placement.assetId)));
  const admittedById = new Map(admittedAssets?.map((asset) => [asset.assetId, asset]));
  const assets = assetIds.every((assetId) => admittedById.has(assetId))
    ? new Map(assetIds.map((id) => [id, admittedById.get(id)!]))
    : await measureStorefront('mongo.composition_sources', () =>
        findPhotoAssetsByIds(db, studioId, sessionId, assetIds)
      );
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
  const storageConcurrency = 3;
  for (let offset = 0; offset < assetIds.length; offset += storageConcurrency) {
    await Promise.all(
      assetIds.slice(offset, offset + storageConcurrency).map(async (assetId) => {
        const asset = assets.get(assetId)!;
        const binary = await measureStorefront('storage.read', () => storage.get(asset.storageKey));
        if (!binary) {
          throw new SmartPaperOrderError(
            404,
            'FILE_NOT_FOUND',
            'A source file is missing from storage.'
          );
        }
        sources.set(assetId, { mimeType: asset.mimeType, data: binary.data });
      })
    );
  }

  const oneCopyLayout = { ...validation.layout, copies: 1 };
  const groups = resolveSmartPaperOutputGroups(oneCopyLayout);
  const created: Array<{ asset: PhotoAsset; contentHashSha256: string }> = [];
  try {
    for (const [groupIndex, group] of groups.entries()) {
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
      await assertLease?.();
      const pdf = await measureStorefront('document.compose', () =>
        composeSmartPaperPdf(groupLayout, sources)
      ).catch((error: unknown) => {
        throw new SmartPaperOrderError(
          422,
          'COMPOSITION_FAILED',
          error instanceof Error ? error.message : 'Unable to compose Smart Paper PDF.'
        );
      });
      const contentHashSha256 = createHash('sha256').update(pdf).digest('hex');
      const pageCount = getSmartPaperPrintablePageCount(groupLayout);
      for (let offset = 0; offset < validation.layout.copies; offset += storageConcurrency) {
        await assertLease?.();
        const batch = Array.from(
          { length: Math.min(storageConcurrency, validation.layout.copies - offset) },
          (_, index) => offset + index
        );
        const results = await Promise.allSettled(
          batch.map(async (copyIndex) => {
            const assetId = randomUUID();
            const asset: PhotoAsset = {
              assetId,
              studioId,
              sessionId,
              originalFilename: `Smart Paper Layout — Copy ${copyIndex + 1} — Group ${groupIndex + 1}.pdf`,
              mimeType: 'application/pdf',
              fileSizeBytes: pdf.byteLength,
              pageCount,
              storageKey: buildAssetStorageKey(
                storage,
                studioId,
                sessionId,
                assetId,
                'smart-paper-layout.pdf'
              ),
              createdAt: new Date().toISOString(),
            };
            // Record the retention key before writing the object so crashes leave it discoverable.
            await measureStorefront('mongo.output_assets', () =>
              createPhotoAssetRecord(db, asset, { smartPaperOutput: true })
            );
            created[copyIndex * groups.length + groupIndex] = { asset, contentHashSha256 };
            await writeRetainedAsset(storage, asset, pdf);
          })
        );
        const failed = results.find((result) => result.status === 'rejected');
        if (failed) throw failed.reason;
      }
    }
    return created;
  } catch (error) {
    for (const output of created) {
      if (output) await discardRetainedAsset(db, storage, output.asset, log);
    }
    throw error;
  }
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
  assertLease?: () => Promise<void>;
  admittedAssets?: readonly PhotoAsset[];
  persist: (
    record: OrderRecordInput
  ) => Promise<{ order: import('@snapprint/contracts').OrderRecord; created: boolean }>;
}): Promise<{ order: import('@snapprint/contracts').OrderRecord; created: boolean }> {
  const { db, storage, log, order, quote, layout, assertLease, admittedAssets, persist } = params;
  const outputs = await composeAndStoreSmartPaperAssets(
    db,
    storage,
    order.studioId,
    order.sessionId,
    layout,
    log,
    assertLease,
    admittedAssets
  );
  const discardOutputs = async () => {
    for (const output of outputs) await discardRetainedAsset(db, storage, output.asset, log);
  };
  let persisting = false;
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
    await assertLease?.();
    persisting = true;
    const result = await persist({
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
    if (!result.created) await discardOutputs();
    return result;
  } catch (error) {
    if (!persisting) {
      await discardOutputs();
    } else {
      // Resolve an ambiguous MongoDB acknowledgement before removing referenced files.
      try {
        if (!(await findOrderById(db, order.studioId, order.orderId))) await discardOutputs();
      } catch (err) {
        log.warn(
          { errName: err instanceof Error ? err.name : undefined, orderId: order.orderId },
          'Order write could not be reconciled'
        );
      }
    }
    throw error;
  }
}
