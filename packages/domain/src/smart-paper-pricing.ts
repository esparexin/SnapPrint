import { SmartPaperLayout } from '@snapprint/contracts';
import {
  calculatePrintCostPerCopyMinor,
  DEFAULT_DOCUMENT_PRINT_RATES,
  PricingMatrix,
} from './print-pricing.js';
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
  rates: PricingMatrix = DEFAULT_DOCUMENT_PRINT_RATES
): SmartPaperLayoutPricing {
  let printablePageCount = 0;
  let sheetsCount = 0;
  let subtotalMinor = 0;
  let unitPriceMinor = 0;
  const resolvedGroups = resolveSmartPaperOutputGroups(layout);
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
    const defaultPaperRates =
      DEFAULT_DOCUMENT_PRINT_RATES[group.paperSize] ?? DEFAULT_DOCUMENT_PRINT_RATES.A4;
    const paperRates = rates[group.paperSize] ?? defaultPaperRates;
    const defaultColorRates =
      defaultPaperRates[group.colorMode] ?? defaultPaperRates.black_and_white;
    const colorRates = paperRates[group.colorMode] ?? defaultColorRates;
    const singleSidedRate = colorRates.singleSidedMinor ?? defaultColorRates.singleSidedMinor;
    const doubleSidedRate = colorRates.doubleSidedMinor ?? defaultColorRates.doubleSidedMinor;
    const isDuplex = group.sides === 'double_sided';
    const groupSheets = isDuplex ? Math.ceil(groupPrintablePages / 2) : groupPrintablePages;
    printablePageCount += groupPrintablePages;
    sheetsCount += groupSheets;
    if (resolvedGroups.length === 1) {
      unitPriceMinor = isDuplex ? doubleSidedRate : singleSidedRate;
    }
    subtotalMinor += calculatePrintCostPerCopyMinor(
      groupPrintablePages,
      isDuplex,
      singleSidedRate,
      doubleSidedRate
    );
  }
  const copies = Math.max(1, Math.min(100, layout.copies));
  subtotalMinor *= copies;

  return {
    printablePageCount,
    sheetsCount,
    totalSheets: sheetsCount * copies,
    copies,
    unitPriceMinor,
    subtotalMinor,
  };
}
