import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  PrintableMarginsMm,
  SmartPaperCrop,
  SmartPaperLayout,
  STANDARD_PAPER_CATALOGUE,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import {
  convertLengthToMillimetres,
  resolveEffectiveOrientation,
  validateSmartPaperLayout,
} from '@snapprint/domain';

export function patchPlacementAt(
  curr: SmartPaperLayout | null,
  index: number,
  patch: Partial<SmartPaperLayout['placements'][number]>
): SmartPaperLayout | null {
  return curr
    ? { ...curr, placements: curr.placements.map((p, i) => (i === index ? { ...p, ...patch } : p)) }
    : curr;
}

export function getValidationMessage(
  validation: ReturnType<typeof validateSmartPaperLayout> | null
): string | null {
  return validation && !validation.valid
    ? (validation.errors[0]?.message ?? 'Adjust placements so they stay within printable bounds.')
    : null;
}

export function resolvePaperSizeMm(
  config: DocumentPrintConfig,
  customPaperSizes: readonly CustomPaperSizeSummary[],
  aspect?: number
): { widthMm: number; heightMm: number; oriented: 'portrait' | 'landscape' } {
  const standard = STANDARD_PAPER_CATALOGUE.find((size) => size.id === config.paperSize);
  const custom = customPaperSizes.find((size) => size.id === config.paperSize);
  const rawW =
    standard?.widthMm ?? (custom ? convertLengthToMillimetres(custom.width, custom.unit) : 210);
  const rawH =
    standard?.heightMm ?? (custom ? convertLengthToMillimetres(custom.height, custom.unit) : 297);
  const baseW = Math.min(rawW, rawH);
  const baseH = Math.max(rawW, rawH);
  const oriented = resolveEffectiveOrientation(config.orientation, aspect ?? 1, 1);
  return oriented === 'landscape'
    ? { widthMm: baseH, heightMm: baseW, oriented }
    : { widthMm: baseW, heightMm: baseH, oriented };
}

export function pairDuplexFaces(
  placements: SmartPaperLayout['placements']
): SmartPaperLayout['placements'] {
  const faceOrder: Array<{ sheet: number; side: 'front' | 'back' }> = [];
  const faceMap = new Map<string, number>();
  for (const placement of placements) {
    const key = `${placement.sheetNumber}:${placement.side}`;
    if (!faceMap.has(key)) {
      faceMap.set(key, faceOrder.length);
      faceOrder.push({ sheet: placement.sheetNumber, side: placement.side });
    }
  }
  return placements.map((placement) => {
    const faceIndex = faceMap.get(`${placement.sheetNumber}:${placement.side}`) ?? 0;
    return {
      ...placement,
      sheetNumber: Math.floor(faceIndex / 2) + 1,
      side: faceIndex % 2 === 0 ? 'front' : 'back',
    };
  });
}

export function deriveInitialAdjustmentSeed(
  configs: DocumentPrintConfig[],
  initialLayout?: SmartPaperLayout
) {
  const combined = new Set<string>();
  const cards = new Set<string>();
  const crops = new Map<string, SmartPaperCrop>();
  if (initialLayout) {
    for (const g of initialLayout.groups ?? []) {
      if (g.groupId.startsWith('cmb_')) g.sourceAssetIds.forEach((id) => combined.add(id));
    }
    for (const p of initialLayout.placements) {
      if (p.frameMode === 'standard_card') cards.add(p.assetId);
      if (p.crop && !crops.has(p.assetId)) crops.set(p.assetId, p.crop);
    }
  } else if (configs.length > 1) {
    configs.forEach((c) => combined.add(c.assetId));
  }
  return { combined, cards, crops };
}

export function buildPrintableMarginsMap(
  capabilities?: StudioPublicCapabilities
): ReadonlyMap<string, PrintableMarginsMm> | undefined {
  const entries: Array<[string, PrintableMarginsMm]> = [];
  for (const [size, caps] of Object.entries(capabilities?.paperSizeCapabilities ?? {})) {
    if (caps.printableMarginsMm) entries.push([size, caps.printableMarginsMm]);
  }
  return entries.length > 0 ? new Map(entries) : undefined;
}

export function listLayoutSheetFaces(
  groups: ReadonlyArray<{ groupId: string; placements: SmartPaperLayout['placements'] }>
): Array<{ groupId: string; sheetNumber: number; side: 'front' | 'back' }> {
  const list: Array<{ groupId: string; sheetNumber: number; side: 'front' | 'back' }> = [];
  for (const group of groups) {
    const seen = new Set<string>();
    for (const p of group.placements) {
      const key = `${p.sheetNumber}:${p.side}`;
      if (!seen.has(key)) {
        seen.add(key);
        list.push({ groupId: group.groupId, sheetNumber: p.sheetNumber, side: p.side });
      }
    }
  }
  return list;
}
