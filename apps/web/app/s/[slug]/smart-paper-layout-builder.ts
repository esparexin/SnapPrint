import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  SmartPaperLayout,
  STANDARD_PAPER_CATALOGUE,
} from '@snapprint/contracts';
import {
  arrangeSmartPaperDocuments,
  convertLengthToMillimetres,
  parsePageRange,
  validateSmartPaperLayout,
} from '@snapprint/domain';

type Paper = { widthMm: number; heightMm: number };
type SourceDimensions = Record<string, { widthMm: string; heightMm: string }>;

export function buildSmartPaperLayout(
  configs: DocumentPrintConfig[],
  pageCounts: Record<string, number>,
  sourceDimensions: SourceDimensions,
  paper: Paper,
  customPaperSizes: readonly CustomPaperSizeSummary[] = []
): SmartPaperLayout {
  const firstConfig = configs[0];
  if (!firstConfig) throw new Error('A source document is required.');

  const sourcePages = configs.flatMap((config) => {
    const pageCount = pageCounts[config.assetId] ?? 1;
    const range = parsePageRange(config.pageSelection, pageCount);
    if (!range.valid) throw new Error(range.error || 'Invalid page selection.');
    const dimensions = sourceDimensions[config.assetId];
    const widthMm = config.scaling === 'fit_to_page' ? paper.widthMm : Number(dimensions?.widthMm);
    const heightMm =
      config.scaling === 'fit_to_page' ? paper.heightMm : Number(dimensions?.heightMm);
    if (!Number.isFinite(widthMm) || !Number.isFinite(heightMm) || widthMm <= 0 || heightMm <= 0) {
      throw new Error('Enter confirmed physical dimensions for each source in millimetres.');
    }
    return Array.from({ length: config.copies }, (_, copyIndex) =>
      range.pages.map((pageNumber) => ({
        assetId: config.assetId,
        pageNumber,
        sourceCopyNumber: copyIndex + 1,
        widthMm,
        heightMm,
        dimensionsConfirmed: true,
      }))
    ).flat();
  });
  const groups = new Map<
    string,
    {
      groupId: string;
      config: DocumentPrintConfig;
      widthMm: number;
      heightMm: number;
      sourcePages: typeof sourcePages;
    }
  >();
  for (const config of configs) {
    const standard = STANDARD_PAPER_CATALOGUE.find((size) => size.id === config.paperSize);
    const custom = customPaperSizes.find((size) => size.id === config.paperSize);
    const groupId = `group_${config.paperSize}_${config.colorMode}_${config.sides}`;
    const existing = groups.get(groupId);
    if (existing) {
      existing.sourcePages.push(...sourcePages.filter((page) => page.assetId === config.assetId));
    } else {
      groups.set(groupId, {
        groupId,
        config,
        widthMm:
          standard?.widthMm ??
          (custom ? convertLengthToMillimetres(custom.width, custom.unit) : paper.widthMm),
        heightMm:
          standard?.heightMm ??
          (custom ? convertLengthToMillimetres(custom.height, custom.unit) : paper.heightMm),
        sourcePages: sourcePages.filter((page) => page.assetId === config.assetId),
      });
    }
  }
  let placements: SmartPaperLayout['placements'] = [];
  for (const group of groups.values()) {
    let groupPlacements = arrangeSmartPaperDocuments(
      group.widthMm,
      group.heightMm,
      group.sourcePages
    ).map((placement) => ({ ...placement, groupId: group.groupId }));
    if (group.config.sides === 'double_sided') {
      groupPlacements = groupPlacements.map((placement, index) => ({
        ...placement,
        sheetNumber: Math.ceil((index + 1) / 2),
        side: index % 2 === 0 ? 'front' : 'back',
      }));
    }
    placements = placements.concat(groupPlacements);
  }
  const next: SmartPaperLayout = {
    version: 1,
    paperSize: firstConfig.paperSize,
    paperWidthMm: paper.widthMm,
    paperHeightMm: paper.heightMm,
    colorMode: firstConfig.colorMode,
    sides: firstConfig.sides,
    copies: 1,
    sources: configs.map((config) => ({
      assetId: config.assetId,
      pageSelection: config.pageSelection,
      copies: config.copies,
      groupId: `group_${config.paperSize}_${config.colorMode}_${config.sides}`,
    })),
    placements,
    groups: Array.from(groups.values()).map((group) => ({
      groupId: group.groupId,
      paperSize: group.config.paperSize,
      paperWidthMm: group.widthMm,
      paperHeightMm: group.heightMm,
      colorMode: group.config.colorMode,
      sides: group.config.sides,
      sourceAssetIds: Array.from(new Set(group.sourcePages.map((page) => page.assetId))),
    })),
  };
  const validation = validateSmartPaperLayout(
    next,
    new Map(configs.map((config) => [config.assetId, pageCounts[config.assetId] ?? 1]))
  );
  if (!validation.valid) throw new Error(validation.errors[0]?.message ?? 'Invalid layout.');
  return validation.layout;
}
