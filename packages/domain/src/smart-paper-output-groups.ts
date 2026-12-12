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

export function compactSmartPaperFaces(
  placements: readonly SmartPaperPlacement[],
  sides: 'single_sided' | 'double_sided'
): SmartPaperPlacement[] {
  const faces: Array<{ sheet: number; side: 'front' | 'back' }> = [];
  const seen = new Set<string>();
  const sorted = [...placements].sort(
    (a, b) => a.sheetNumber - b.sheetNumber || (a.side === b.side ? 0 : a.side === 'front' ? -1 : 1)
  );
  for (const p of sorted) {
    const key = `${p.sheetNumber}:${p.side}`;
    if (!seen.has(key)) {
      seen.add(key);
      faces.push({ sheet: p.sheetNumber, side: p.side });
    }
  }
  const mapping = new Map<string, { sheetNumber: number; side: 'front' | 'back' }>();
  faces.forEach((face, idx) => {
    mapping.set(`${face.sheet}:${face.side}`, {
      sheetNumber: sides === 'double_sided' ? Math.floor(idx / 2) + 1 : idx + 1,
      side: sides === 'double_sided' ? (idx % 2 === 0 ? 'front' : 'back') : 'front',
    });
  });
  return placements.map((p) => {
    const next = mapping.get(`${p.sheetNumber}:${p.side}`)!;
    return { ...p, sheetNumber: next.sheetNumber, side: next.side };
  });
}

/** Append an independently edited set of images without moving any confirmed placement. */
export function appendSmartPaperOutputGroups(
  confirmed: SmartPaperLayout,
  added: SmartPaperLayout
): SmartPaperLayout {
  const current = resolveSmartPaperOutputGroups(confirmed);
  const used = new Set(current.map((group) => group.groupId));
  let nextId = 1;
  const additional = resolveSmartPaperOutputGroups(added).map((group) => {
    let groupId = group.groupId;
    while (used.has(groupId)) groupId = `added_${nextId++}`;
    used.add(groupId);
    return { ...group, groupId };
  });
  const groups = [...current, ...additional];
  const groupBySource = new Map(
    groups.flatMap(({ groupId, sourceAssetIds }) => sourceAssetIds.map((id) => [id, groupId]))
  );
  return {
    ...confirmed,
    sources: [...confirmed.sources, ...added.sources].map((source) => ({
      ...source,
      groupId: groupBySource.get(source.assetId),
    })),
    groups: groups.map(
      ({ groupId, paperSize, paperWidthMm, paperHeightMm, colorMode, sides, sourceAssetIds }) => ({
        groupId,
        paperSize,
        paperWidthMm,
        paperHeightMm,
        colorMode,
        sides,
        sourceAssetIds,
      })
    ),
    placements: groups.flatMap(({ groupId, placements }) =>
      placements.map((placement) => ({ ...placement, groupId }))
    ),
  };
}
