import { SmartPaperLayout, SmartPaperPlacement } from '@snapprint/contracts';

export interface SmartPaperResolvedOutputGroup {
  groupId: string;
  paperSize: SmartPaperLayout['paperSize'];
  paperWidthMm: number;
  paperHeightMm: number;
  colorMode: SmartPaperLayout['colorMode'];
  sides: SmartPaperLayout['sides'];
  sourceAssetIds: string[];
  placements: SmartPaperPlacement[];
}

export function resolveSmartPaperOutputGroups(
  layout: SmartPaperLayout
): SmartPaperResolvedOutputGroup[] {
  if (!layout.groups || layout.groups.length === 0) {
    return [
      {
        groupId: 'default',
        paperSize: layout.paperSize,
        paperWidthMm: layout.paperWidthMm,
        paperHeightMm: layout.paperHeightMm,
        colorMode: layout.colorMode,
        sides: layout.sides,
        sourceAssetIds: layout.sources.map((source) => source.assetId),
        placements: layout.placements,
      },
    ];
  }
  return layout.groups.map((group) => ({
    groupId: group.groupId,
    paperSize: group.paperSize,
    paperWidthMm: group.paperWidthMm,
    paperHeightMm: group.paperHeightMm,
    colorMode: group.colorMode,
    sides: group.sides,
    sourceAssetIds: group.sourceAssetIds,
    placements: layout.placements.filter((placement) => placement.groupId === group.groupId),
  }));
}
