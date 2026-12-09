import type { CustomPaperSizeSummary, SmartPaperLayout } from '@snapprint/contracts';
import { resolveFormatLabel } from '@snapprint/domain';

interface SheetGroupInfo {
  groupId: string;
  paperSize?: string;
  colorMode?: string;
  sides?: string;
  sourceAssetIds?: readonly string[];
  placements: SmartPaperLayout['placements'];
}

function hasMultipleOutputSpecs(groups: ReadonlyArray<SheetGroupInfo>): boolean {
  if (groups.length <= 1) return false;
  const first = groups[0]!;
  return groups.some(
    (g) =>
      g.paperSize !== first.paperSize || g.colorMode !== first.colorMode || g.sides !== first.sides
  );
}

export function listLayoutSheetFaces(
  groups: ReadonlyArray<SheetGroupInfo>,
  _docs?: ReadonlyArray<{ assetId: string; filename: string }>,
  customSizes?: readonly CustomPaperSizeSummary[]
): Array<{
  groupId: string;
  groupLabel?: string;
  displayPageNumber: number;
  sheetNumber: number;
  side: 'front' | 'back';
}> {
  const list: Array<{
    groupId: string;
    groupLabel?: string;
    displayPageNumber: number;
    sheetNumber: number;
    side: 'front' | 'back';
  }> = [];
  const showSpec = hasMultipleOutputSpecs(groups);
  const hasDuplex = groups.some((g) => g.sides === 'double_sided');
  let sheetCounter = 0;

  for (const group of groups) {
    const specParts = showSpec
      ? [
          group.paperSize ? resolveFormatLabel(group.paperSize, customSizes) : '',
          group.colorMode === 'color' ? 'Color' : group.colorMode ? 'B&W' : '',
        ].filter(Boolean)
      : [];
    const groupLabel = specParts.length > 0 ? specParts.join(' ') : undefined;
    const seenSheets = new Map<number, number>();
    const seenFaces = new Set<string>();
    for (const p of group.placements) {
      if (!seenSheets.has(p.sheetNumber)) {
        sheetCounter += 1;
        seenSheets.set(p.sheetNumber, sheetCounter);
      }
      const key = `${p.sheetNumber}:${p.side}`;
      if (!seenFaces.has(key)) {
        seenFaces.add(key);
        const pageNum = seenSheets.get(p.sheetNumber)!;
        const sideSuffix =
          hasDuplex || p.side === 'back' ? ` (${p.side === 'back' ? 'Back' : 'Front'})` : '';
        list.push({
          groupId: group.groupId,
          groupLabel: groupLabel
            ? `${groupLabel}${sideSuffix}`
            : hasDuplex || p.side === 'back'
              ? p.side === 'back'
                ? 'Back'
                : 'Front'
              : undefined,
          displayPageNumber: pageNum,
          sheetNumber: p.sheetNumber,
          side: p.side,
        });
      }
    }
  }
  return list;
}

export function resolveTargetFaceIndex(
  layout: SmartPaperLayout,
  target?: { groupId: string; sheetNumber: number; side: 'front' | 'back' }
): number {
  if (!target) return 0;
  const faces = listLayoutSheetFaces(
    layout.groups?.map((g) => ({
      ...g,
      placements: layout.placements.filter((p) => p.groupId === g.groupId),
    })) ?? [{ groupId: 'default', placements: layout.placements }]
  );
  const idx = faces.findIndex(
    (f) =>
      f.groupId === target.groupId && f.sheetNumber === target.sheetNumber && f.side === target.side
  );
  return idx >= 0 ? idx : 0;
}
