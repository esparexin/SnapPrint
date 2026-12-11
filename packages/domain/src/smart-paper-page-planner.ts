import type {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  SmartPaperCrop,
  SmartPaperLayout,
} from '@snapprint/contracts';
import { STANDARD_CARD_DIMENSIONS_MM } from '@snapprint/contracts';
import { parsePageRange } from './page-range.js';
import {
  calculateFitGeometry,
  convertLengthToMillimetres,
  PhysicalDimensions,
} from './print-geometry.js';
import { validateSmartPaperLayout } from './smart-paper-layout-validation.js';
import { resolveSmartPaperOutputGroups } from './smart-paper-output-groups.js';
import { findFreeSlotOnPage } from './smart-paper-slot-finder.js';

export { findFreeSlotOnPage } from './smart-paper-slot-finder.js';
type Placement = SmartPaperLayout['placements'][number];

function resolveGroupPaperDimensionsMm(
  cfg: DocumentPrintConfig,
  customPaperSizes?: readonly CustomPaperSizeSummary[]
): { widthMm: number; heightMm: number } {
  const custom = customPaperSizes?.find((s) => s.id === cfg.paperSize);
  const customDims: PhysicalDimensions | undefined = custom
    ? {
        widthMm: convertLengthToMillimetres(custom.width, custom.unit),
        heightMm: convertLengthToMillimetres(custom.height, custom.unit),
        widthInches: 0,
        heightInches: 0,
      }
    : undefined;
  const fit = calculateFitGeometry(1, 1, cfg.paperSize, cfg.orientation, customDims);
  return { widthMm: fit.paperWidthMm, heightMm: fit.paperHeightMm };
}

export interface AddPagePlanResult {
  layout: SmartPaperLayout;
  unplacedAssetIds: string[];
  incompatibleAssetIds: string[];
  targetFace?: { groupId: string; sheetNumber: number; side: 'front' | 'back' };
  insufficientSpaceMessage: string | null;
}

export function planAddDocumentsToLayout(input: {
  baseLayout: SmartPaperLayout;
  configs: DocumentPrintConfig[];
  pageCounts: Record<string, number>;
  customPaperSizes?: readonly CustomPaperSizeSummary[];
  aspectRatios: ReadonlyMap<string, number>;
  cardIds: ReadonlySet<string>;
  cropsByAsset: ReadonlyMap<string, SmartPaperCrop>;
  newAssetIds: readonly string[];
  mode: 'same_page' | 'different_page';
  targetFace?: { groupId: string; sheetNumber: number; side: 'front' | 'back' };
}): AddPagePlanResult {
  const {
    baseLayout,
    configs,
    pageCounts,
    customPaperSizes,
    aspectRatios,
    cardIds,
    cropsByAsset,
    newAssetIds,
    mode,
  } = input;
  const groups = resolveSmartPaperOutputGroups(baseLayout).map((g) => ({
    groupId: g.groupId,
    paperSize: g.paperSize,
    paperWidthMm: g.paperWidthMm,
    paperHeightMm: g.paperHeightMm,
    colorMode: g.colorMode,
    sides: g.sides,
    sourceAssetIds: [...g.sourceAssetIds],
  }));
  const sources = baseLayout.sources.map((s) => ({
    ...s,
    groupId: s.groupId ?? groups[0]!.groupId,
  }));
  const targetGroup = groups.find((g) => g.groupId === input.targetFace?.groupId) ?? groups[0]!;
  const placements: Placement[] = baseLayout.placements.map((p) =>
    p.groupId ? p : { ...p, groupId: targetGroup.groupId }
  );
  let activeSheet = input.targetFace?.sheetNumber ?? 1;
  let activeSide = input.targetFace?.side ?? 'front';
  let navFace = input.targetFace;
  const unplacedAssetIds: string[] = [];
  const incompatibleAssetIds: string[] = [];

  for (const assetId of newAssetIds) {
    const cfg = configs.find((c) => c.assetId === assetId);
    if (!cfg || sources.some((s) => s.assetId === assetId)) continue;
    const range = parsePageRange(cfg.pageSelection, pageCounts[assetId] ?? 1);
    if (!range.valid) continue;
    const isCard = cardIds.has(assetId);
    const crop = cropsByAsset.get(assetId);
    const rawAspect = aspectRatios.get(assetId);
    const sameSpecs =
      cfg.paperSize === targetGroup.paperSize &&
      cfg.colorMode === targetGroup.colorMode &&
      cfg.sides === targetGroup.sides;
    const groupId = targetGroup.groupId;

    if (mode === 'same_page') {
      if (!sameSpecs) {
        incompatibleAssetIds.push(assetId);
        unplacedAssetIds.push(assetId);
        continue;
      }
      const aspect =
        rawAspect && rawAspect > 0 && crop
          ? rawAspect * (crop.widthRatio / Math.max(0.05, crop.heightRatio))
          : (rawAspect ?? targetGroup.paperWidthMm / targetGroup.paperHeightMm);
      const added: Placement[] = [];
      let failed = false;
      for (let copyNum = 1; copyNum <= cfg.copies && !failed; copyNum++) {
        for (const pageNum of range.pages) {
          const faceExisting = [...placements, ...added].filter(
            (p) =>
              (p.groupId ?? 'default') === groupId &&
              p.sheetNumber === activeSheet &&
              p.side === activeSide
          );
          const slot = findFreeSlotOnPage(
            faceExisting,
            targetGroup.paperWidthMm,
            targetGroup.paperHeightMm,
            aspect,
            isCard
          );
          if (!slot.fits) {
            failed = true;
            break;
          }
          added.push({
            assetId,
            pageNumber: pageNum,
            sourceCopyNumber: copyNum,
            sheetNumber: activeSheet,
            side: activeSide,
            xMm: slot.xMm,
            yMm: slot.yMm,
            widthMm: slot.widthMm,
            heightMm: slot.heightMm,
            rotationDegrees: slot.rotationDegrees,
            frameMode: isCard ? 'standard_card' : 'visual',
            ...(crop ? { crop } : {}),
            groupId,
          });
        }
      }
      if (failed) {
        unplacedAssetIds.push(assetId);
        continue;
      }
      if (!targetGroup.sourceAssetIds.includes(assetId)) targetGroup.sourceAssetIds.push(assetId);
      sources.push({ assetId, pageSelection: cfg.pageSelection, copies: cfg.copies, groupId });
      placements.push(...added);
      navFace = { groupId, sheetNumber: activeSheet, side: activeSide };
    } else {
      const groupPlacements = placements.filter((p) => (p.groupId ?? 'default') === groupId);
      const maxSheet = Math.max(0, ...groupPlacements.map((p) => p.sheetNumber));
      const maxHasBack = groupPlacements.some(
        (p) => p.sheetNumber === maxSheet && p.side === 'back'
      );
      let destGroup = targetGroup;
      let startSheet = maxSheet + 1;
      if (!sameSpecs || (targetGroup.sides === 'double_sided' && maxSheet > 0 && !maxHasBack)) {
        const dims = sameSpecs
          ? { widthMm: targetGroup.paperWidthMm, heightMm: targetGroup.paperHeightMm }
          : resolveGroupPaperDimensionsMm(cfg, customPaperSizes);
        destGroup = {
          groupId: `pg_${assetId.slice(0, 12)}_${groups.length + 1}`,
          paperSize: cfg.paperSize,
          paperWidthMm: dims.widthMm,
          paperHeightMm: dims.heightMm,
          colorMode: cfg.colorMode,
          sides: cfg.sides,
          sourceAssetIds: [],
        };
        groups.push(destGroup);
        startSheet = 1;
      }
      const aspect =
        rawAspect && rawAspect > 0 && crop
          ? rawAspect * (crop.widthRatio / Math.max(0.05, crop.heightRatio))
          : (rawAspect ?? destGroup.paperWidthMm / destGroup.paperHeightMm);
      if (!destGroup.sourceAssetIds.includes(assetId)) destGroup.sourceAssetIds.push(assetId);
      sources.push({
        assetId,
        pageSelection: cfg.pageSelection,
        copies: cfg.copies,
        groupId: destGroup.groupId,
      });
      let sNum = startSheet;
      for (let copyNum = 1; copyNum <= cfg.copies; copyNum++) {
        for (const pageNum of range.pages) {
          const fit = findFreeSlotOnPage(
            [],
            destGroup.paperWidthMm,
            destGroup.paperHeightMm,
            aspect,
            isCard
          );
          const fallbackW = isCard ? STANDARD_CARD_DIMENSIONS_MM.widthMm : destGroup.paperWidthMm;
          const fallbackH = isCard ? STANDARD_CARD_DIMENSIONS_MM.heightMm : destGroup.paperHeightMm;
          placements.push({
            assetId,
            pageNumber: pageNum,
            sourceCopyNumber: copyNum,
            sheetNumber: sNum,
            side: 'front',
            xMm: 0,
            yMm: 0,
            widthMm: fit.fits ? fit.widthMm : fallbackW,
            heightMm: fit.fits ? fit.heightMm : fallbackH,
            rotationDegrees: fit.fits ? fit.rotationDegrees : 0,
            frameMode: isCard ? 'standard_card' : 'visual',
            ...(crop ? { crop } : {}),
            groupId: destGroup.groupId,
          });
          sNum += 1;
        }
      }
      activeSheet = startSheet;
      activeSide = 'front';
      navFace = { groupId: destGroup.groupId, sheetNumber: startSheet, side: 'front' };
    }
  }

  const candidate: SmartPaperLayout = { ...baseLayout, sources, groups, placements };
  const pageMap = new Map(configs.map((c) => [c.assetId, pageCounts[c.assetId] ?? 1]));
  const validated = validateSmartPaperLayout(candidate, pageMap);
  let msg: string | null = null;
  if (incompatibleAssetIds.length > 0) {
    msg = `The added document has different print settings (paper size, colour, or sides) than Page ${activeSheet}. Move it to a Different Page to keep its print settings, or update its settings to match Page ${activeSheet}.`;
  } else if (unplacedAssetIds.length > 0) {
    msg = `Not enough free space on Page ${activeSheet} for the new photo without moving or shrinking existing items. Move it to a Different Page, or resize an existing item and retry.`;
  }
  return {
    layout: validated.valid ? validated.layout : candidate,
    unplacedAssetIds,
    incompatibleAssetIds,
    targetFace: navFace,
    insufficientSpaceMessage: msg,
  };
}
