import type {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  SmartPaperLayout,
} from '@snapprint/contracts';
import type { UploadedDocInfo } from './document-print-workflow-helpers';
import {
  findLargestEmptyRegionOnFace,
  getEffectivePlacementDimensions,
  resolveFormatLabel,
  resolveSmartPaperOutputGroups,
} from '@snapprint/domain';
import { getPaperCanvasStyle, resolveVisiblePlacements } from './smart-paper-ui-helpers';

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
  const faces = listLayoutSheetFaces(resolveSmartPaperOutputGroups(layout));
  const idx = faces.findIndex(
    (f) =>
      f.groupId === target.groupId && f.sheetNumber === target.sheetNumber && f.side === target.side
  );
  return idx >= 0 ? idx : 0;
}

export function findOverlappingIndices(
  visible: ReadonlyArray<{ p: SmartPaperLayout['placements'][number]; index: number }>,
  transient?: { index: number; patch: Partial<SmartPaperLayout['placements'][number]> } | null
): Set<number> {
  const boxes = visible.map(({ p, index }) => {
    const cur = transient?.index === index ? { ...p, ...transient.patch } : p;
    const dim = getEffectivePlacementDimensions(cur);
    return { index, x: cur.xMm, y: cur.yMm, w: dim.widthMm, h: dim.heightMm };
  });
  const overlapping = new Set<number>();
  for (let i = 0; i < boxes.length; i++) {
    const a = boxes[i]!;
    for (let j = i + 1; j < boxes.length; j++) {
      const b = boxes[j]!;
      if (
        a.x < b.x + b.w - 0.01 &&
        a.x + a.w > b.x + 0.01 &&
        a.y < b.y + b.h - 0.01 &&
        a.y + a.h > b.y + 0.01
      ) {
        overlapping.add(a.index);
        overlapping.add(b.index);
      }
    }
  }
  return overlapping;
}

export function buildWorkflowSelectionKey(
  configs: ReadonlyArray<unknown>,
  pageCounts: Record<string, number>
): string {
  return `${JSON.stringify(configs)}:${JSON.stringify(pageCounts)}`;
}

export function createWorkflowRefs<
  TLayout,
  TScope extends { slug: string; sessionId: string; hasDocs: boolean },
>(editorOpen: boolean, layoutSel: TLayout, draftScope?: TScope) {
  return {
    editorOpen,
    layoutSel,
    scope: draftScope,
    prevScope: draftScope ? `${draftScope.slug}:${draftScope.sessionId}` : '',
    hadDocs: Boolean(draftScope?.hasDocs),
    added: new Set<string>(),
    spec: null as Pick<DocumentPrintConfig, 'paperSize' | 'colorMode' | 'sides'> | null,
    onCancel: null as (() => void) | null,
    upload: null as ((imageOnly?: boolean) => void) | null,
  };
}

export function buildAppliedLayoutSelection(
  layout: SmartPaperLayout,
  configs: readonly DocumentPrintConfig[],
  pageCounts: Record<string, number>
): { key: string; layout: SmartPaperLayout } {
  const inLayout = new Set(layout.sources.map((s) => s.assetId));
  const spNext = configs.filter((c) => inLayout.has(c.assetId));
  const counts = Object.fromEntries(spNext.map((c) => [c.assetId, pageCounts[c.assetId] ?? 1]));
  return { key: buildWorkflowSelectionKey(spNext, counts), layout };
}

export function resolveSmartPaperPreviewGroup(
  layout: SmartPaperLayout,
  assetId: string,
  docs: UploadedDocInfo[],
  customPaperSizes?: readonly CustomPaperSizeSummary[]
) {
  const groups = resolveSmartPaperOutputGroups(layout);
  const group = groups.find((g) => g.placements.some((p) => p.assetId === assetId)) ?? groups[0];
  if (!group) return null;
  const faces = listLayoutSheetFaces([group], docs, customPaperSizes);
  const facePlacements = faces.map(
    (_, i) => resolveVisiblePlacements([group], faces, i, layout.placements).visible
  );
  return { group, faces, facePlacements };
}

export function resolveFacePrintSpec(
  layout: SmartPaperLayout | null,
  face: { groupId: string } | undefined,
  resolveGroups: (l: SmartPaperLayout) => ReadonlyArray<{
    groupId: string;
    paperSize: DocumentPrintConfig['paperSize'];
    colorMode: DocumentPrintConfig['colorMode'];
    sides: DocumentPrintConfig['sides'];
  }>
) {
  if (!layout || !face) return undefined;
  const g = resolveGroups(layout).find((x) => x.groupId === face.groupId);
  return g ? { paperSize: g.paperSize, colorMode: g.colorMode, sides: g.sides } : undefined;
}

export function resolveTilePreview(
  p: SmartPaperLayout['placements'][number],
  docs: UploadedDocInfo[],
  pdfPages: Record<string, { objectUrl?: string }>
) {
  const doc = docs.find((d) => d.assetId === p.assetId);
  const filename = doc?.filename ?? 'Document';
  const isPdf = filename.toLowerCase().endsWith('.pdf');
  return {
    filename,
    imgSrc: isPdf ? pdfPages[`${p.assetId}:${p.pageNumber}`]?.objectUrl : doc?.previewUrl,
  };
}

export function computeEditorFaceView(
  layout: SmartPaperLayout,
  docs: UploadedDocInfo[],
  customPaperSizes: readonly CustomPaperSizeSummary[] | undefined,
  faceIdx: number
) {
  const groups = resolveSmartPaperOutputGroups(layout);
  const faces = listLayoutSheetFaces(groups, docs, customPaperSizes);
  const { activeFace, activeGroup, visible } = resolveVisiblePlacements(
    groups,
    faces,
    faceIdx,
    layout.placements
  );
  const paperW = activeGroup?.paperWidthMm ?? layout.paperWidthMm;
  const paperH = activeGroup?.paperHeightMm ?? layout.paperHeightMm;
  const emptyRegion = findLargestEmptyRegionOnFace(
    visible.map((v) => v.p),
    paperW,
    paperH
  );
  return {
    faces,
    activeFace,
    activeGroup,
    visible,
    paperW,
    paperH,
    emptyRegion,
    canvasStyle: getPaperCanvasStyle(paperW, paperH),
  };
}
