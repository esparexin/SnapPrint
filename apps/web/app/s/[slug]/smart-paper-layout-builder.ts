import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  PrintableMarginsMm,
  SmartPaperCrop,
  SmartPaperLayout,
  STANDARD_CARD_DIMENSIONS_MM,
} from '@snapprint/contracts';
import {
  arrangeSmartPaperDocuments,
  parsePageRange,
  rotateMarginsClockwiseForLandscape,
  SmartPaperSourceDocument,
  validateSmartPaperLayout,
} from '@snapprint/domain';
import {
  buildPrintableMarginsMap,
  deriveInitialAdjustmentSeed,
  listLayoutSheetFaces,
  pairDuplexFaces,
  resolvePaperSizeMm,
} from './smart-paper-layout-helpers';

export { buildPrintableMarginsMap, deriveInitialAdjustmentSeed, listLayoutSheetFaces };

export interface SmartPaperBuildOptions {
  combinedAssetIds?: ReadonlySet<string>;
  standardCardAssetIds?: ReadonlySet<string>;
  cropsByAsset?: ReadonlyMap<string, SmartPaperCrop>;
  aspectRatiosByAsset?: ReadonlyMap<string, number>;
  printableMarginsByPaperSize?: ReadonlyMap<string, PrintableMarginsMm>;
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
      oriented: 'portrait' | 'landscape';
      sourceAssetIds: string[];
      sourcePages: SmartPaperSourceDocument[];
    }
  >();

  for (const config of configs) {
    const pageCount = pageCounts[config.assetId] ?? 1;
    const range = parsePageRange(config.pageSelection, pageCount);
    if (!range.valid) throw new Error(range.error || 'Invalid page selection.');

    const crop = options.cropsByAsset?.get(config.assetId);
    const rawAspect = options.aspectRatiosByAsset?.get(config.assetId);
    const aspect =
      rawAspect && rawAspect > 0 && crop
        ? rawAspect * (crop.widthRatio / Math.max(0.05, crop.heightRatio))
        : rawAspect;
    const paperDims = resolvePaperSizeMm(config, customPaperSizes, aspect);
    const isCard = cardIds.has(config.assetId);
    const isCombined = combinedIds.has(config.assetId);
    const groupId = isCombined
      ? `cmb_${config.paperSize}_${config.colorMode}_${config.sides}_${paperDims.oriented}`
      : `sep_${config.assetId}`;
    const rawMargins = options.printableMarginsByPaperSize?.get(config.paperSize);
    const groupMargins =
      rawMargins && paperDims.oriented === 'landscape'
        ? rotateMarginsClockwiseForLandscape(rawMargins)
        : rawMargins;
    const printableW = Math.max(
      10,
      paperDims.widthMm - (groupMargins?.leftMm ?? 0) - (groupMargins?.rightMm ?? 0)
    );
    const printableH = Math.max(
      10,
      paperDims.heightMm - (groupMargins?.topMm ?? 0) - (groupMargins?.bottomMm ?? 0)
    );
    const scaleCap = isCombined ? 0.48 : 1;
    const nonCardW =
      !isCard && aspect && aspect > 0 && (isCombined || Boolean(crop) || Boolean(groupMargins))
        ? Math.min(printableW, printableH * scaleCap * aspect)
        : printableW;
    const nonCardH =
      !isCard && aspect && aspect > 0 && (isCombined || Boolean(crop) || Boolean(groupMargins))
        ? Math.min(printableH * scaleCap, nonCardW / aspect)
        : printableH;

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
        oriented: paperDims.oriented,
        sourceAssetIds: [config.assetId],
        sourcePages: docEntries,
      });
    }
  }

  let placements: SmartPaperLayout['placements'] = [];
  const printableMarginsByGroup = new Map<string, PrintableMarginsMm>();
  for (const group of groups.values()) {
    const rawMargins = options.printableMarginsByPaperSize?.get(group.config.paperSize);
    const groupMargins =
      rawMargins && group.oriented === 'landscape'
        ? rotateMarginsClockwiseForLandscape(rawMargins)
        : rawMargins;
    if (groupMargins) printableMarginsByGroup.set(group.groupId, groupMargins);
    let groupPlacements: SmartPaperLayout['placements'] = arrangeSmartPaperDocuments(
      group.widthMm,
      group.heightMm,
      group.sourcePages,
      groupMargins
    ).map((p) => ({ ...p, groupId: group.groupId }));
    if (group.config.sides === 'double_sided') groupPlacements = pairDuplexFaces(groupPlacements);
    placements = placements.concat(groupPlacements);
  }

  const firstPaper = resolvePaperSizeMm(
    firstConfig,
    customPaperSizes,
    options.aspectRatiosByAsset?.get(firstConfig.assetId)
  );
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
      const docOriented = resolvePaperSizeMm(
        config,
        customPaperSizes,
        options.aspectRatiosByAsset?.get(config.assetId)
      ).oriented;
      return {
        assetId: config.assetId,
        pageSelection: config.pageSelection,
        copies: config.copies,
        groupId: isCombined
          ? `cmb_${config.paperSize}_${config.colorMode}_${config.sides}_${docOriented}`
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
    new Map(configs.map((c) => [c.assetId, pageCounts[c.assetId] ?? 1])),
    { printableMarginsByGroup }
  );
  if (!validation.valid) throw new Error(validation.errors[0]?.message ?? 'Invalid layout.');
  return validation.layout;
}
