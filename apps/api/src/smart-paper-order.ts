import {
  AllowedMimeType,
  DocumentPrintConfig,
  QuoteItemBreakdown,
  PhotoAsset,
  QuoteResponse,
  SmartPaperLayout,
  SmartPaperLayoutSnapshot,
} from '@snapprint/contracts';
import {
  applyFirstPrintPricingToQuoteItems,
  calculateOrderQuote,
  calculateSmartPaperLayoutPricing,
  classifyUploadWorkflow,
  FlexiblePricingMatrix,
  isSupportedSmartPaperImage,
  resolveSmartPaperOutputGroups,
  validateSmartPaperLayout,
} from '@snapprint/domain';
import { hashSmartPaperLayout } from '@snapprint/domain/server';
import { Db } from 'mongodb';
import { listCustomPaperSizes } from './repositories/custom-paper-size.repository.js';
import { measureStorefront } from './storefront-performance.js';
import {
  SmartPaperOrderError,
  verifySmartPaperDimensions,
} from './smart-paper-order-validation.js';

export { SmartPaperOrderError } from './smart-paper-order-validation.js';

type AdmittedItem = {
  config: DocumentPrintConfig;
  filename: string;
  mimeType?: AllowedMimeType;
  documentPageCount: number;
  asset?: PhotoAsset;
  rates?: FlexiblePricingMatrix;
  printerId?: string;
  printerName?: string;
  paperSizeLabel?: string;
};

export async function buildSmartPaperQuote(
  db: Db,
  studioId: string,
  items: readonly AdmittedItem[],
  layout: SmartPaperLayout,
  rates?: FlexiblePricingMatrix
): Promise<QuoteResponse> {
  const firstItem = items[0];
  if (!firstItem)
    throw new SmartPaperOrderError(400, 'INVALID_LAYOUT', 'A source document is required.');

  let customSizes: ReturnType<typeof listCustomPaperSizes> | undefined;
  const getCustomSizes = () =>
    (customSizes ??= measureStorefront('mongo.custom_paper_sizes', () =>
      listCustomPaperSizes(db, studioId)
    ));
  for (const group of resolveSmartPaperOutputGroups(layout)) {
    await verifySmartPaperDimensions(
      {
        ...layout,
        paperSize: group.paperSize,
        paperWidthMm: group.paperWidthMm,
        paperHeightMm: group.paperHeightMm,
      },
      getCustomSizes
    );
  }
  const layoutSources = new Map(layout.sources.map((source) => [source.assetId, source]));
  const layoutItems = items.filter((item) => layoutSources.has(item.config.assetId));
  const normalItems = items.filter((item) => !layoutSources.has(item.config.assetId));
  if (layoutItems.some((item) => !isSupportedSmartPaperImage(item.filename, item.mimeType))) {
    throw new SmartPaperOrderError(
      422,
      'SMART_PAPER_IMAGES_ONLY',
      'Smart Paper layouts support supported images only. PDFs and other documents must remain independent print items.'
    );
  }
  if (
    layoutSources.size !== layoutItems.length ||
    normalItems.some((item) => !classifyUploadWorkflow(item.filename, item.mimeType))
  ) {
    throw new SmartPaperOrderError(
      422,
      'LAYOUT_SOURCE_MISMATCH',
      'Each confirmed layout source must match exactly one order item, and standalone files must be supported.'
    );
  }
  for (const item of layoutItems) {
    const source = layoutSources.get(item.config.assetId);
    if (
      !source ||
      source.copies !== item.config.copies ||
      source.pageSelection !== item.config.pageSelection
    ) {
      throw new SmartPaperOrderError(
        422,
        'LAYOUT_SOURCE_MISMATCH',
        'The confirmed layout does not match the selected source pages and copies.'
      );
    }
  }

  const sourcePageCounts = new Map(
    layoutItems.map((item) => [item.config.assetId, item.documentPageCount])
  );
  const sourceWorkflowKinds = new Map(
    layoutItems.map((item) => [
      item.config.assetId,
      classifyUploadWorkflow(item.filename, item.mimeType) ?? 'image',
    ])
  );
  const validation = validateSmartPaperLayout(layout, sourcePageCounts, sourceWorkflowKinds);
  if (!validation.valid) {
    throw new SmartPaperOrderError(400, 'INVALID_LAYOUT', validation.errors[0]!.message);
  }
  const referencedAssets = new Set(layout.placements.map((placement) => placement.assetId));
  if (layoutItems.some((item) => !referencedAssets.has(item.config.assetId))) {
    throw new SmartPaperOrderError(
      400,
      'UNUSED_SOURCE_DOCUMENT',
      'Every selected document must appear in the confirmed layout.'
    );
  }

  const layoutHash = hashSmartPaperLayout(validation.layout);
  const groups = resolveSmartPaperOutputGroups(validation.layout);
  const itemsByCopy: QuoteItemBreakdown[] = [];
  const itemRatesList: Array<FlexiblePricingMatrix | undefined> = [];
  for (let copyIndex = 0; copyIndex < validation.layout.copies; copyIndex++) {
    for (let groupIndex = 0; groupIndex < groups.length; groupIndex++) {
      const group = groups[groupIndex]!;
      const groupLayout: SmartPaperLayout = {
        ...validation.layout,
        groups: undefined,
        copies: 1,
        paperSize: group.paperSize,
        paperWidthMm: group.paperWidthMm,
        paperHeightMm: group.paperHeightMm,
        colorMode: group.colorMode,
        sides: group.sides,
        placements: group.placements,
      };
      const groupItems = layoutItems.filter((item) =>
        group.sourceAssetIds.includes(item.config.assetId)
      );
      const representative = groupItems[0];
      if (!representative || groupItems.length !== group.sourceAssetIds.length) {
        throw new SmartPaperOrderError(
          422,
          'LAYOUT_SOURCE_MISMATCH',
          'Each output group must match the selected order documents.'
        );
      }
      const itemRates = representative.rates ?? rates;
      const pricing = calculateSmartPaperLayoutPricing(groupLayout, itemRates);
      if (
        groupItems.some(
          (item) =>
            item.config.paperSize !== group.paperSize ||
            item.config.colorMode !== group.colorMode ||
            item.config.sides !== group.sides
        )
      ) {
        throw new SmartPaperOrderError(
          422,
          'INCOMPATIBLE_PRINT_SETTINGS',
          'A layout group contains incompatible paper, colour or sides settings.'
        );
      }
      const hasStandardCard = group.placements.some((p) => p.frameMode === 'standard_card');
      itemsByCopy.push({
        itemId: `sp_${layoutHash.slice(0, 20)}_copy_${String(copyIndex + 1).padStart(3, '0')}_group_${String(groupIndex + 1).padStart(2, '0')}`,
        assetId: representative.config.assetId,
        filename: `Smart Paper Layout — Copy ${copyIndex + 1} — Group ${groupIndex + 1}.pdf`,
        paperSize: group.paperSize,
        colorMode: group.colorMode,
        sides: group.sides,
        orientation: group.paperWidthMm > group.paperHeightMm ? 'landscape' : 'portrait',
        scaling: hasStandardCard ? 'actual_size' : 'fit_to_page',
        pageSelection: 'all',
        copies: 1,
        documentPageCount: pricing.printablePageCount,
        selectedPagesCount: pricing.printablePageCount,
        sheetsCount: pricing.sheetsCount,
        unitPriceMinor: pricing.unitPriceMinor,
        subtotalMinor: pricing.subtotalMinor,
        printerId: representative.printerId,
        printerName: representative.printerName,
        paperSizeLabel: representative.paperSizeLabel,
        smartPaperLayoutHash: layoutHash,
      });
      itemRatesList.push(itemRates);
    }
  }
  const normalQuote =
    normalItems.length > 0 ? calculateOrderQuote({ items: [...normalItems], rates }) : null;
  if (normalQuote) {
    normalQuote.items.forEach((item, idx) => {
      itemsByCopy.push(item);
      itemRatesList.push(normalItems[idx]?.rates ?? rates);
    });
  }
  const finalized = applyFirstPrintPricingToQuoteItems(
    itemsByCopy.map((breakdown, idx) => ({ breakdown, rates: itemRatesList[idx] }))
  );
  const smartPaperLayout: SmartPaperLayoutSnapshot = { layout: validation.layout, layoutHash };

  return {
    items: finalized.items,
    totalSheets: finalized.totalSheets,
    totalAmountMinor: finalized.totalAmountMinor,
    ...(finalized.pricingBreakdown ? { pricingBreakdown: finalized.pricingBreakdown } : {}),
    currency: 'INR',
    calculatedAt: new Date().toISOString(),
    smartPaperLayout,
  };
}
