import type { SmartPaperLayout } from '@snapprint/contracts';
import { parsePageRange } from './page-range.js';
import {
  compactSmartPaperFaces,
  resolveSmartPaperOutputGroups,
} from './smart-paper-output-groups.js';

type Placement = SmartPaperLayout['placements'][number];

function formatPageSelectionFromNumbers(pages: readonly number[]): string {
  const sorted = Array.from(new Set(pages)).sort((a, b) => a - b);
  if (sorted.length === 0) return '1';
  const parts: string[] = [];
  let start = sorted[0]!;
  let end = start;
  for (let i = 1; i < sorted.length; i++) {
    const curr = sorted[i]!;
    if (curr === end + 1) {
      end = curr;
    } else {
      parts.push(start === end ? `${start}` : `${start}-${end}`);
      start = curr;
      end = curr;
    }
  }
  parts.push(start === end ? `${start}` : `${start}-${end}`);
  return parts.join(',');
}

export function removePlacementFromLayout(
  layout: SmartPaperLayout,
  placementIndex: number
): SmartPaperLayout | null {
  if (placementIndex < 0 || placementIndex >= layout.placements.length) return layout;
  if (layout.placements.length <= 1) return null;

  const removed = layout.placements[placementIndex]!;
  const remaining = layout.placements.filter((_, i) => i !== placementIndex);
  const assetRemaining = remaining.filter((p) => p.assetId === removed.assetId);

  // Re-compact remaining copies & selected pages for the affected source only.
  let updatedPlacements = remaining;
  let nextSources = [...layout.sources];
  if (assetRemaining.length === 0) {
    nextSources = nextSources.filter((s) => s.assetId !== removed.assetId);
  } else {
    const copyNums = Array.from(new Set(assetRemaining.map((p) => p.sourceCopyNumber))).sort(
      (a, b) => a - b
    );
    const copyRemap = new Map(copyNums.map((c, idx) => [c, idx + 1]));
    const pagesLeft = Array.from(new Set(assetRemaining.map((p) => p.pageNumber))).sort(
      (a, b) => a - b
    );
    updatedPlacements = updatedPlacements.map((p) =>
      p.assetId === removed.assetId
        ? { ...p, sourceCopyNumber: copyRemap.get(p.sourceCopyNumber) ?? 1 }
        : p
    );
    nextSources = nextSources.map((s) => {
      if (s.assetId !== removed.assetId) return s;
      const maxPage = Math.max(1, ...pagesLeft);
      const parsed = parsePageRange(s.pageSelection, maxPage);
      const stillMatchesAllPages =
        parsed.valid &&
        parsed.pages.length === pagesLeft.length &&
        parsed.pages.every((pg, idx) => pg === pagesLeft[idx]);
      return {
        ...s,
        copies: copyNums.length,
        pageSelection: stillMatchesAllPages
          ? s.pageSelection
          : formatPageSelectionFromNumbers(pagesLeft),
      };
    });
  }

  const resolvedGroups = resolveSmartPaperOutputGroups(layout);
  const nextGroups = resolvedGroups
    .map((g) => ({
      ...g,
      sourceAssetIds: g.sourceAssetIds.filter((id) => nextSources.some((s) => s.assetId === id)),
    }))
    .filter((g) => g.sourceAssetIds.length > 0);

  const compactedPlacements: Placement[] = [];
  const defaultGroupId = nextGroups[0]?.groupId ?? 'default';
  const normalized = updatedPlacements.map((p) =>
    p.groupId ? p : { ...p, groupId: defaultGroupId }
  );
  for (const g of nextGroups) {
    compactedPlacements.push(
      ...compactSmartPaperFaces(
        normalized.filter((p) => p.groupId === g.groupId),
        g.sides
      )
    );
  }

  const primaryGroup = nextGroups[0];
  return {
    ...layout,
    ...(primaryGroup
      ? {
          paperSize: primaryGroup.paperSize,
          paperWidthMm: primaryGroup.paperWidthMm,
          paperHeightMm: primaryGroup.paperHeightMm,
          colorMode: primaryGroup.colorMode,
          sides: primaryGroup.sides,
        }
      : {}),
    sources: nextSources.map((s) => ({
      ...s,
      groupId: nextGroups.find((g) => g.sourceAssetIds.includes(s.assetId))?.groupId ?? s.groupId,
    })),
    placements: compactedPlacements,
    groups: nextGroups.map((g) => ({
      groupId: g.groupId,
      paperSize: g.paperSize,
      paperWidthMm: g.paperWidthMm,
      paperHeightMm: g.paperHeightMm,
      colorMode: g.colorMode,
      sides: g.sides,
      sourceAssetIds: g.sourceAssetIds,
    })),
  };
}
