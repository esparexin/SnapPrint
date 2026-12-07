import {
  DocumentPrintConfig,
  PrintableMarginsMm,
  QuoteItemBreakdown,
  QuoteResponse,
  SmartPaperLayout,
  SmartPaperLayoutSnapshot,
} from '@snapprint/contracts';
import {
  calculateSmartPaperLayoutPricing,
  hashSmartPaperLayout,
  PricingMatrix,
  resolveSmartPaperOutputGroups,
  validateSmartPaperLayout,
} from '@snapprint/domain';
import { Db } from 'mongodb';
import { getStudioActivePrintersAndCapabilities } from './repositories/printer-allowance.repository.js';
import { AGENT_UPDATE_REQUIRED_MESSAGE } from './repositories/print-scaling-admission.helper.js';
import {
  SmartPaperOrderError,
  verifySmartPaperDimensions,
} from './smart-paper-order-validation.js';

export { SmartPaperOrderError } from './smart-paper-order-validation.js';

type AdmittedItem = {
  config: DocumentPrintConfig;
  filename: string;
  documentPageCount: number;
  rates?: PricingMatrix;
  printerId?: string;
  printerName?: string;
  paperSizeLabel?: string;
};

export async function buildSmartPaperQuote(
  db: Db,
  studioId: string,
  items: readonly AdmittedItem[],
  layout: SmartPaperLayout,
  rates?: PricingMatrix
): Promise<QuoteResponse> {
  const firstItem = items[0];
  if (!firstItem)
    throw new SmartPaperOrderError(400, 'INVALID_LAYOUT', 'A source document is required.');

  for (const group of resolveSmartPaperOutputGroups(layout)) {
    await verifySmartPaperDimensions(db, studioId, {
      ...layout,
      paperSize: group.paperSize,
      paperWidthMm: group.paperWidthMm,
      paperHeightMm: group.paperHeightMm,
    });
  }
  const layoutSources = new Map(layout.sources.map((source) => [source.assetId, source]));
  if (layoutSources.size !== items.length) {
    throw new SmartPaperOrderError(
      422,
      'LAYOUT_SOURCE_MISMATCH',
      'The confirmed layout must include every selected source document exactly once.'
    );
  }
  for (const item of items) {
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
    items.map((item) => [item.config.assetId, item.documentPageCount])
  );
  const { activePrinters, capabilities } = await getStudioActivePrintersAndCapabilities(
    db,
    studioId
  );
  if (activePrinters.length > 0 && capabilities.supportsAdvancedScaling === false) {
    throw new SmartPaperOrderError(422, 'AGENT_UPDATE_REQUIRED', AGENT_UPDATE_REQUIRED_MESSAGE);
  }
  const printableMarginsByGroup = new Map<string, PrintableMarginsMm>();
  for (const g of resolveSmartPaperOutputGroups(layout)) {
    const m = capabilities.paperSizeCapabilities?.[g.paperSize]?.printableMarginsMm;
    if (m) printableMarginsByGroup.set(g.groupId, m);
  }
  const validation = validateSmartPaperLayout(layout, sourcePageCounts, {
    printableMarginsByGroup,
  });
  if (!validation.valid) {
    throw new SmartPaperOrderError(400, 'INVALID_LAYOUT', validation.errors[0]!.message);
  }
  const referencedAssets = new Set(layout.placements.map((placement) => placement.assetId));
  if (items.some((item) => !referencedAssets.has(item.config.assetId))) {
    throw new SmartPaperOrderError(
      400,
      'UNUSED_SOURCE_DOCUMENT',
      'Every selected document must appear in the confirmed layout.'
    );
  }

  const layoutHash = hashSmartPaperLayout(validation.layout);
  const groups = resolveSmartPaperOutputGroups(validation.layout);
  const itemsByCopy: QuoteItemBreakdown[] = [];
  let totalSheets = 0;
  let totalAmountMinor = 0;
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
      const groupItems = items.filter((item) => group.sourceAssetIds.includes(item.config.assetId));
      const representative = groupItems[0];
      if (!representative || groupItems.length !== group.sourceAssetIds.length) {
        throw new SmartPaperOrderError(
          422,
          'LAYOUT_SOURCE_MISMATCH',
          'Each output group must match the selected order documents.'
        );
      }
      const pricing = calculateSmartPaperLayoutPricing(groupLayout, representative.rates ?? rates);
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
      const subtotalMinor = pricing.subtotalMinor;
      totalSheets += pricing.totalSheets;
      totalAmountMinor += subtotalMinor;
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
        subtotalMinor,
        printerId: representative.printerId,
        printerName: representative.printerName,
        paperSizeLabel: representative.paperSizeLabel,
        smartPaperLayoutHash: layoutHash,
      });
    }
  }
  const smartPaperLayout: SmartPaperLayoutSnapshot = { layout: validation.layout, layoutHash };

  return {
    items: itemsByCopy,
    totalSheets,
    totalAmountMinor,
    currency: 'INR',
    calculatedAt: new Date().toISOString(),
    smartPaperLayout,
  };
}
