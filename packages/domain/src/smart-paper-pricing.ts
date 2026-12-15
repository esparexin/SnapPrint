import { QuoteItemBreakdown, SmartPaperLayout } from '@snapprint/contracts';
import {
  applyFirstPrintPricingToQuoteItems,
  resolveEffectiveSheetRates,
} from './first-print-pricing.js';
import { DEFAULT_DOCUMENT_PRINT_RATES, FlexiblePricingMatrix } from './print-pricing.js';
import { getSmartPaperPrintablePageCount } from './smart-paper-layout-validation.js';
import { resolveSmartPaperOutputGroups } from './smart-paper-output-groups.js';

export interface SmartPaperLayoutPricing {
  printablePageCount: number;
  sheetsCount: number;
  totalSheets: number;
  copies: number;
  unitPriceMinor: number;
  subtotalMinor: number;
}

export function calculateSmartPaperLayoutPricing(
  layout: SmartPaperLayout,
  rates: FlexiblePricingMatrix = DEFAULT_DOCUMENT_PRINT_RATES
): SmartPaperLayoutPricing {
  let printablePageCount = 0;
  let sheetsCount = 0;
  let unitPriceMinor = 0;
  const copies = Math.max(1, Math.min(100, layout.copies));
  const resolvedGroups = resolveSmartPaperOutputGroups(layout);
  const pricingEntries: Array<{ breakdown: QuoteItemBreakdown; rates?: FlexiblePricingMatrix }> =
    [];

  for (const group of resolvedGroups) {
    const groupLayout = {
      ...layout,
      groups: undefined,
      paperSize: group.paperSize,
      paperWidthMm: group.paperWidthMm,
      paperHeightMm: group.paperHeightMm,
      colorMode: group.colorMode,
      sides: group.sides,
      placements: group.placements,
    };
    const groupPrintablePages = getSmartPaperPrintablePageCount(groupLayout);
    const colorRates = resolveEffectiveSheetRates(rates, group.paperSize, group.colorMode);
    const isDuplex = group.sides === 'double_sided';
    const groupSheets = isDuplex ? Math.ceil(groupPrintablePages / 2) : groupPrintablePages;
    printablePageCount += groupPrintablePages;
    sheetsCount += groupSheets;
    if (resolvedGroups.length === 1) {
      unitPriceMinor = isDuplex ? colorRates.doubleSidedMinor : colorRates.singleSidedMinor;
    }
    pricingEntries.push({
      rates,
      breakdown: {
        assetId: group.sourceAssetIds[0] ?? 'smart_paper_group',
        filename: group.groupId,
        paperSize: group.paperSize,
        colorMode: group.colorMode,
        sides: group.sides,
        orientation: group.paperWidthMm > group.paperHeightMm ? 'landscape' : 'portrait',
        scaling: 'fit_to_page',
        pageSelection: 'all',
        copies,
        documentPageCount: groupPrintablePages,
        selectedPagesCount: groupPrintablePages,
        sheetsCount: groupSheets,
        unitPriceMinor: isDuplex ? colorRates.doubleSidedMinor : colorRates.singleSidedMinor,
        subtotalMinor: 0,
      },
    });
  }

  const finalized = applyFirstPrintPricingToQuoteItems(pricingEntries);

  return {
    printablePageCount,
    sheetsCount,
    totalSheets: sheetsCount * copies,
    copies,
    unitPriceMinor,
    subtotalMinor: finalized.totalAmountMinor,
  };
}
