import {
  SmartPaperLayout,
  SmartPaperPlacement,
  STANDARD_CARD_DIMENSIONS_MM,
} from '@snapprint/contracts';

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

export function validateSmartPaperOutputGroups(layout: SmartPaperLayout): string[] {
  const errors: string[] = [];
  if (layout.groups && layout.groups.length > 0) {
    const groupById = new Map<string, (typeof layout.groups)[number]>();
    const sourceToGroup = new Map<string, string>();
    const declaredSourceIds = new Set(layout.sources.map((source) => source.assetId));
    for (const group of layout.groups) {
      if (groupById.has(group.groupId)) {
        errors.push('Output group identifiers must be unique.');
        continue;
      }
      groupById.set(group.groupId, group);
      if (new Set(group.sourceAssetIds).size !== group.sourceAssetIds.length) {
        errors.push('An output group cannot list the same source document more than once.');
      }
      for (const assetId of group.sourceAssetIds) {
        if (!declaredSourceIds.has(assetId)) {
          errors.push('An output group references an undeclared source document.');
        } else if (sourceToGroup.has(assetId)) {
          errors.push('A source document can belong to only one output group.');
        } else {
          sourceToGroup.set(assetId, group.groupId);
        }
      }
    }
    for (const source of layout.sources) {
      const assignedGroup = sourceToGroup.get(source.assetId);
      if (!assignedGroup || (source.groupId && source.groupId !== assignedGroup)) {
        errors.push('Every source document must belong to its declared output group.');
      }
    }
    for (const placement of layout.placements) {
      const group = placement.groupId ? groupById.get(placement.groupId) : undefined;
      if (!group || !group.sourceAssetIds.includes(placement.assetId)) {
        errors.push('Every placement must belong to a declared output group for its source.');
      }
    }
  }
  for (const group of resolveSmartPaperOutputGroups(layout)) {
    if (group.placements.length === 0) {
      errors.push('Every output group must contain at least one placement.');
      continue;
    }
    const sheets = new Map<number, Set<'front' | 'back'>>();
    for (const placement of group.placements) {
      const sides = sheets.get(placement.sheetNumber) ?? new Set<'front' | 'back'>();
      sides.add(placement.side);
      sheets.set(placement.sheetNumber, sides);
    }
    const sheetNumbers = Array.from(sheets.keys()).sort((a, b) => a - b);
    for (let index = 0; index < sheetNumbers.length; index++) {
      const sides = sheets.get(sheetNumbers[index]!)!;
      if (sheetNumbers[index] !== index + 1 || !sides.has('front')) {
        errors.push('Layout sheets must be consecutive and include a front side.');
        continue;
      }
      if (group.sides === 'double_sided' && index < sheetNumbers.length - 1 && !sides.has('back')) {
        errors.push('Only the last double-sided sheet may have an empty back side.');
      }
    }
  }
  for (const placement of layout.placements) {
    if (placement.frameMode === 'standard_card') {
      const matchesCard =
        Math.abs(placement.widthMm - STANDARD_CARD_DIMENSIONS_MM.widthMm) <= 0.01 &&
        Math.abs(placement.heightMm - STANDARD_CARD_DIMENSIONS_MM.heightMm) <= 0.01;
      if (!matchesCard) {
        errors.push('Standard card placements must preserve 85.60 × 53.98 mm target dimensions.');
      }
    }
  }
  return errors;
}

export function getSmartPaperPrintablePageCount(layout: SmartPaperLayout): number {
  let printablePages = 0;
  for (const group of resolveSmartPaperOutputGroups(layout)) {
    const sidesBySheet = new Map<number, Set<'front' | 'back'>>();
    for (const placement of group.placements) {
      const sides = sidesBySheet.get(placement.sheetNumber) ?? new Set<'front' | 'back'>();
      sides.add(placement.side);
      sidesBySheet.set(placement.sheetNumber, sides);
    }
    const sheetNumbers = Array.from(sidesBySheet.keys()).sort((a, b) => a - b);
    if (sheetNumbers.some((sheetNumber, index) => sheetNumber !== index + 1)) {
      throw new Error('Layout sheets must be consecutive.');
    }
    if (group.sides === 'single_sided') {
      if (Array.from(sidesBySheet.values()).some((sides) => sides.has('back'))) {
        throw new Error('Single-sided layouts cannot contain back-side placements.');
      }
      printablePages += sheetNumbers.length;
      continue;
    }
    for (let index = 0; index < sheetNumbers.length; index++) {
      const sides = sidesBySheet.get(sheetNumbers[index]!)!;
      if (!sides.has('front')) throw new Error('Every layout sheet must include a front side.');
      if (index < sheetNumbers.length - 1 && !sides.has('back')) {
        throw new Error('Only the last double-sided sheet may have an empty back side.');
      }
    }
    const lastSides = sidesBySheet.get(sheetNumbers[sheetNumbers.length - 1]!)!;
    printablePages += sheetNumbers.length * 2 - (lastSides.has('back') ? 0 : 1);
  }
  return printablePages;
}
