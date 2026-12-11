import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  SmartPaperCrop,
  SmartPaperLayout,
  STANDARD_CARD_DIMENSIONS_MM,
  STANDARD_PAPER_CATALOGUE,
} from '@snapprint/contracts';
import {
  arrangeSmartPaperDocuments,
  convertLengthToMillimetres,
  parsePageRange,
  removePlacementFromLayout,
  SmartPaperSourceDocument,
  validateSmartPaperLayout,
} from '@snapprint/domain';

export interface SmartPaperBuildOptions {
  combinedAssetIds?: ReadonlySet<string>;
  standardCardAssetIds?: ReadonlySet<string>;
  cropsByAsset?: ReadonlyMap<string, SmartPaperCrop>;
  aspectRatiosByAsset?: ReadonlyMap<string, number>;
}

function resolvePaperSizeMm(
  config: DocumentPrintConfig,
  customPaperSizes: readonly CustomPaperSizeSummary[]
): { widthMm: number; heightMm: number } {
  const standard = STANDARD_PAPER_CATALOGUE.find((size) => size.id === config.paperSize);
  const custom = customPaperSizes.find((size) => size.id === config.paperSize);
  const baseW =
    standard?.widthMm ?? (custom ? convertLengthToMillimetres(custom.width, custom.unit) : 210);
  const baseH =
    standard?.heightMm ?? (custom ? convertLengthToMillimetres(custom.height, custom.unit) : 297);
  return config.orientation === 'landscape'
    ? { widthMm: baseH, heightMm: baseW }
    : { widthMm: baseW, heightMm: baseH };
}

function pairDuplexFaces(
  placements: SmartPaperLayout['placements']
): SmartPaperLayout['placements'] {
  const faceOrder: Array<{ sheet: number; side: 'front' | 'back' }> = [];
  const faceMap = new Map<string, number>();
  for (const placement of placements) {
    const key = `${placement.sheetNumber}:${placement.side}`;
    if (!faceMap.has(key)) {
      faceMap.set(key, faceOrder.length);
      faceOrder.push({ sheet: placement.sheetNumber, side: placement.side });
    }
  }
  return placements.map((placement) => {
    const faceIndex = faceMap.get(`${placement.sheetNumber}:${placement.side}`) ?? 0;
    return {
      ...placement,
      sheetNumber: Math.floor(faceIndex / 2) + 1,
      side: faceIndex % 2 === 0 ? 'front' : 'back',
    };
  });
}

export function buildSmartPaperLayout(
  configs: DocumentPrintConfig[],
  pageCounts: Record<string, number>,
  customPaperSizes: readonly CustomPaperSizeSummary[] = [],
  options: SmartPaperBuildOptions = {}
): SmartPaperLayout {
  const firstConfig = configs[0];
  if (!firstConfig) throw new Error('A source document is required.');

  const combinedIds = options.combinedAssetIds ?? new Set<string>();
  const cardIds = options.standardCardAssetIds ?? new Set<string>();
  const groups = new Map<
    string,
    {
      groupId: string;
      config: DocumentPrintConfig;
      widthMm: number;
      heightMm: number;
      sourceAssetIds: string[];
      sourcePages: SmartPaperSourceDocument[];
    }
  >();

  for (const config of configs) {
    const pageCount = pageCounts[config.assetId] ?? 1;
    const range = parsePageRange(config.pageSelection, pageCount);
    if (!range.valid) throw new Error(range.error || 'Invalid page selection.');

    const paperDims = resolvePaperSizeMm(config, customPaperSizes);
    const isCard = cardIds.has(config.assetId);
    const isCombined = combinedIds.has(config.assetId);
    const groupId = isCombined
      ? `cmb_${config.paperSize}_${config.colorMode}_${config.sides}_${config.orientation}`
      : `sep_${config.assetId}`;

    const crop = options.cropsByAsset?.get(config.assetId);
    const rawAspect = options.aspectRatiosByAsset?.get(config.assetId);
    const aspect =
      rawAspect && rawAspect > 0 && crop
        ? rawAspect * (crop.widthRatio / Math.max(0.05, crop.heightRatio))
        : rawAspect;
    const nonCardW =
      !isCard && aspect && aspect > 0
        ? Math.min(paperDims.widthMm, paperDims.heightMm * (isCombined ? 0.48 : 1) * aspect)
        : paperDims.widthMm;
    const nonCardH =
      !isCard && aspect && aspect > 0
        ? Math.min(paperDims.heightMm * (isCombined ? 0.48 : 1), nonCardW / aspect)
        : paperDims.heightMm;

    const docEntries: SmartPaperSourceDocument[] = Array.from(
      { length: config.copies },
      (_, copyIndex) =>
        range.pages.map((pageNumber) => ({
          assetId: config.assetId,
          pageNumber,
          sourceCopyNumber: copyIndex + 1,
          widthMm: isCard ? STANDARD_CARD_DIMENSIONS_MM.widthMm : Number(nonCardW.toFixed(2)),
          heightMm: isCard ? STANDARD_CARD_DIMENSIONS_MM.heightMm : Number(nonCardH.toFixed(2)),
          frameMode: isCard ? ('standard_card' as const) : ('visual' as const),
          crop,
        }))
    ).flat();

    const existing = groups.get(groupId);
    if (existing) {
      existing.sourceAssetIds.push(config.assetId);
      existing.sourcePages.push(...docEntries);
    } else {
      groups.set(groupId, {
        groupId,
        config,
        widthMm: paperDims.widthMm,
        heightMm: paperDims.heightMm,
        sourceAssetIds: [config.assetId],
        sourcePages: docEntries,
      });
    }
  }

  let placements: SmartPaperLayout['placements'] = [];
  for (const group of groups.values()) {
    let groupPlacements: SmartPaperLayout['placements'] = arrangeSmartPaperDocuments(
      group.widthMm,
      group.heightMm,
      group.sourcePages
    ).map((placement) => ({ ...placement, groupId: group.groupId }));
    if (group.config.sides === 'double_sided') {
      groupPlacements = pairDuplexFaces(groupPlacements);
    }
    placements = placements.concat(groupPlacements);
  }

  const firstPaper = resolvePaperSizeMm(firstConfig, customPaperSizes);
  const next: SmartPaperLayout = {
    version: 1,
    paperSize: firstConfig.paperSize,
    paperWidthMm: firstPaper.widthMm,
    paperHeightMm: firstPaper.heightMm,
    colorMode: firstConfig.colorMode,
    sides: firstConfig.sides,
    copies: 1,
    sources: configs.map((config) => {
      const isCombined = combinedIds.has(config.assetId);
      return {
        assetId: config.assetId,
        pageSelection: config.pageSelection,
        copies: config.copies,
        groupId: isCombined
          ? `cmb_${config.paperSize}_${config.colorMode}_${config.sides}_${config.orientation}`
          : `sep_${config.assetId}`,
      };
    }),
    placements,
    groups: Array.from(groups.values()).map((group) => ({
      groupId: group.groupId,
      paperSize: group.config.paperSize,
      paperWidthMm: group.widthMm,
      paperHeightMm: group.heightMm,
      colorMode: group.config.colorMode,
      sides: group.config.sides,
      sourceAssetIds: Array.from(new Set(group.sourceAssetIds)),
    })),
  };

  const validation = validateSmartPaperLayout(
    next,
    new Map(configs.map((config) => [config.assetId, pageCounts[config.assetId] ?? 1]))
  );
  if (!validation.valid) throw new Error(validation.errors[0]?.message ?? 'Invalid layout.');
  return validation.layout;
}

export function deriveInitialAdjustmentSeed(
  configs: DocumentPrintConfig[],
  initialLayout?: SmartPaperLayout,
  pageCounts?: Record<string, number>
) {
  const combined = new Set<string>();
  const cards = new Set<string>();
  const crops = new Map<string, SmartPaperCrop>();
  if (initialLayout) {
    for (const g of initialLayout.groups ?? []) {
      if (g.groupId.startsWith('cmb_')) g.sourceAssetIds.forEach((id) => combined.add(id));
    }
    for (const p of initialLayout.placements) {
      if (p.frameMode === 'standard_card') cards.add(p.assetId);
      if (p.crop && !crops.has(p.assetId)) crops.set(p.assetId, p.crop);
    }
  } else if (pageCounts) {
    const bySpec = new Map<string, string[]>();
    for (const c of configs) {
      const range = parsePageRange(c.pageSelection, pageCounts[c.assetId] ?? 1);
      if (!range.valid || range.pages.length !== 1 || c.copies !== 1) continue;
      const specKey = `${c.paperSize}:${c.colorMode}:${c.sides}:${c.orientation}`;
      const list = bySpec.get(specKey) ?? [];
      list.push(c.assetId);
      bySpec.set(specKey, list);
    }
    bySpec.forEach((ids) => ids.length >= 2 && ids.forEach((id) => combined.add(id)));
  }
  return { combined, cards, crops };
}

export { listLayoutSheetFaces } from './smart-paper-sheet-labels';

export function removeAssetsFromLayout(
  layout: SmartPaperLayout,
  removedIds: readonly string[]
): SmartPaperLayout {
  let next = layout;
  for (const id of removedIds) {
    for (let idx = next.placements.length - 1; idx >= 0; idx--) {
      if (next.placements[idx]!.assetId === id) {
        const shrunk = removePlacementFromLayout(next, idx);
        if (shrunk) next = shrunk;
      }
    }
  }
  return next;
}
