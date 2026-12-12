import type {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  SmartPaperLayout,
} from '@snapprint/contracts';
import { getEffectivePlacementDimensions } from './smart-paper-card-framing.js';
import { parsePageRange } from './page-range.js';
import { resolveSmartPaperPaperDimensions } from './print-geometry.js';
import { validateSmartPaperLayout } from './smart-paper-layout-validation.js';
import {
  compactSmartPaperFaces,
  resolveSmartPaperOutputGroups,
} from './smart-paper-output-groups.js';

type Placement = SmartPaperLayout['placements'][number];

function updateSourceCopies(
  placements: Placement[],
  assetId: string,
  previousCopies: number,
  copies: number
): Placement[] {
  const retained = placements.filter((p) => p.assetId !== assetId || p.sourceCopyNumber <= copies);
  if (copies <= previousCopies) return retained;

  const template = placements.filter(
    (p) => p.assetId === assetId && p.sourceCopyNumber === previousCopies
  );
  const firstSheet = Math.min(...template.map((p) => p.sheetNumber));
  const sheetSpan = Math.max(...template.map((p) => p.sheetNumber)) - firstSheet + 1;
  let lastSheet = Math.max(...placements.map((p) => p.sheetNumber));
  for (let copy = previousCopies + 1; copy <= copies; copy++) {
    retained.push(
      ...template.map((p) => ({
        ...p,
        sourceCopyNumber: copy,
        sheetNumber: lastSheet + 1 + p.sheetNumber - firstSheet,
      }))
    );
    lastSheet += sheetSpan;
  }
  return retained;
}

export function updateSmartPaperSettings(
  layout: SmartPaperLayout,
  current: DocumentPrintConfig,
  updated: DocumentPrintConfig,
  pageCounts: Record<string, number>,
  customPaperSizes?: readonly CustomPaperSizeSummary[]
):
  | { layout: SmartPaperLayout; groupAssetIds: readonly string[] }
  | { reason: string; outOfBoundsLayout?: SmartPaperLayout } {
  const { assetId, paperSize, colorMode, sides, orientation, copies, pageSelection } = updated;
  const groups = resolveSmartPaperOutputGroups(layout);
  const group = groups.find((group) => group.sourceAssetIds.includes(assetId))!;
  const source = layout.sources.find((source) => source.assetId === assetId)!;

  if (updated.scaling !== current.scaling) {
    return { reason: 'Print scaling would override the custom image sizes.' };
  }
  if (pageSelection !== source.pageSelection) {
    const previous = parsePageRange(source.pageSelection, pageCounts[assetId] ?? 1);
    const next = parsePageRange(pageSelection, pageCounts[assetId] ?? 1);
    if (!next.valid || previous.pages.join(',') !== next.pages.join(',')) {
      return { reason: 'The new page selection does not match the images in the saved layout.' };
    }
  }

  const paperChanged = paperSize !== group.paperSize || orientation !== current.orientation;
  const dimensions = paperChanged
    ? resolveSmartPaperPaperDimensions(updated, customPaperSizes)
    : { widthMm: group.paperWidthMm, heightMm: group.paperHeightMm };
  if (!dimensions) return { reason: 'The dimensions for this paper size are unavailable.' };
  const spec = {
    paperSize,
    paperWidthMm: dimensions.widthMm,
    paperHeightMm: dimensions.heightMm,
    colorMode,
    sides,
  };
  const groupPlacements =
    copies === source.copies
      ? group.placements
      : updateSourceCopies(group.placements, assetId, source.copies, copies);
  const nextPlacements =
    sides === group.sides && copies === source.copies
      ? groupPlacements
      : compactSmartPaperFaces(groupPlacements, sides);
  const candidate: SmartPaperLayout = {
    ...layout,
    ...(group === groups[0] ? spec : {}),
    groups: layout.groups?.map((g) => (g.groupId === group.groupId ? { ...g, ...spec } : g)),
    placements: groups.flatMap((g) => (g === group ? nextPlacements : g.placements)),
    sources: layout.sources.map((s) => (s === source ? { ...s, copies, pageSelection } : s)),
  };
  const counts = new Map(Object.entries(pageCounts));
  const validation = validateSmartPaperLayout(candidate, counts);
  return validation.valid
    ? { layout: validation.layout, groupAssetIds: group.sourceAssetIds }
    : {
        reason: validation.errors[0]!.message,
        ...(paperSize === group.paperSize &&
        orientation !== current.orientation &&
        validation.errors.every((error) => error.code === 'OUT_OF_BOUNDS')
          ? { outOfBoundsLayout: candidate }
          : {}),
      };
}

function refitFace(placements: Placement[], width: number, height: number) {
  const left = Math.min(...placements.map((p) => p.xMm));
  const top = Math.min(...placements.map((p) => p.yMm));
  const right = Math.max(
    ...placements.map((p) => p.xMm + getEffectivePlacementDimensions(p).widthMm)
  );
  const bottom = Math.max(
    ...placements.map((p) => p.yMm + getEffectivePlacementDimensions(p).heightMm)
  );
  if (right <= width && bottom <= height) return placements;
  const spanX = right - left;
  const spanY = bottom - top;
  // Scale the face together to preserve spacing and avoid introducing overlaps.
  const scale = Math.min(1, width / spanX, height / spanY);
  if (scale < 1 && placements.some((p) => p.frameMode === 'standard_card')) return null;
  const x = Math.max(0, Math.min(left, width - spanX * scale));
  const y = Math.max(0, Math.min(top, height - spanY * scale));
  return placements.map((p) => ({
    ...p,
    xMm: x + (p.xMm - left) * scale,
    yMm: y + (p.yMm - top) * scale,
    widthMm: p.widthMm * scale,
    heightMm: p.heightMm * scale,
  }));
}

export function refitSmartPaperGroup(
  layout: SmartPaperLayout,
  groupId: string,
  pageCounts: Record<string, number>
): SmartPaperLayout | null {
  const group = resolveSmartPaperOutputGroups(layout).find((entry) => entry.groupId === groupId);
  if (!group) return null;
  const faces = new Map<string, Placement[]>();
  for (const placement of group.placements) {
    const key = `${placement.sheetNumber}:${placement.side}`;
    const face = faces.get(key) ?? [];
    face.push(placement);
    faces.set(key, face);
  }
  const replacements = new Map<Placement, Placement>();
  for (const face of faces.values()) {
    const fitted = refitFace(face, group.paperWidthMm, group.paperHeightMm);
    if (!fitted) return null;
    face.forEach((placement, index) => replacements.set(placement, fitted[index]!));
  }
  const candidate = {
    ...layout,
    placements: layout.placements.map((p) => replacements.get(p) ?? p),
  };
  const checked = validateSmartPaperLayout(candidate, new Map(Object.entries(pageCounts)));
  return checked.valid ? checked.layout : null;
}
