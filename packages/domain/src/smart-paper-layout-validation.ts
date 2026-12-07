import { createHash } from 'node:crypto';
import {
  SmartPaperLayout,
  SmartPaperLayoutSchema,
  SmartPaperPlacement,
} from '@snapprint/contracts';
import { parsePageRange } from './page-range.js';
import { resolveSmartPaperOutputGroups } from './smart-paper-output-groups.js';

export interface SmartPaperLayoutError {
  code: 'INVALID_LAYOUT' | 'UNKNOWN_SOURCE' | 'PAGE_OUT_OF_RANGE' | 'OUT_OF_BOUNDS' | 'OVERLAP';
  message: string;
  placementIndex?: number;
}

export type SmartPaperLayoutValidation =
  | { valid: true; layout: SmartPaperLayout }
  | { valid: false; errors: SmartPaperLayoutError[] };

function getPlacementSize(placement: SmartPaperPlacement) {
  return placement.rotationDegrees === 90
    ? { widthMm: placement.heightMm, heightMm: placement.widthMm }
    : { widthMm: placement.widthMm, heightMm: placement.heightMm };
}

export function validateSmartPaperLayout(
  input: unknown,
  sourcePageCounts: ReadonlyMap<string, number>
): SmartPaperLayoutValidation {
  const parsed = SmartPaperLayoutSchema.safeParse(input);
  if (!parsed.success) {
    return {
      valid: false,
      errors: [
        {
          code: 'INVALID_LAYOUT',
          message: parsed.error.issues.map((issue) => issue.message).join('; '),
        },
      ],
    };
  }

  const layout = parsed.data;
  const errors: SmartPaperLayoutError[] = [];
  const sources = new Map(layout.sources.map((source) => [source.assetId, source]));
  const selectedPagesBySource = new Map<string, Set<number>>();
  const placementCounts = new Map<string, Map<number, Map<number, number>>>();
  for (const placement of layout.placements) {
    const copies = placementCounts.get(placement.assetId) ?? new Map();
    const pages = copies.get(placement.sourceCopyNumber) ?? new Map();
    pages.set(placement.pageNumber, (pages.get(placement.pageNumber) ?? 0) + 1);
    copies.set(placement.sourceCopyNumber, pages);
    placementCounts.set(placement.assetId, copies);
  }
  if (sources.size !== layout.sources.length) {
    errors.push({
      code: 'INVALID_LAYOUT',
      message: 'A source document may appear only once in the layout source list.',
    });
  }
  for (const source of layout.sources) {
    const pageCount = sourcePageCounts.get(source.assetId);
    if (pageCount === undefined) {
      errors.push({
        code: 'UNKNOWN_SOURCE',
        message: 'A layout source does not belong to this order session.',
      });
      continue;
    }
    const selectedPages = parsePageRange(source.pageSelection, pageCount);
    if (!selectedPages.valid) {
      errors.push({
        code: 'INVALID_LAYOUT',
        message: selectedPages.error ?? 'Invalid source page selection.',
      });
      continue;
    }
    selectedPagesBySource.set(source.assetId, new Set(selectedPages.pages));
    for (let sourceCopyNumber = 1; sourceCopyNumber <= source.copies; sourceCopyNumber++) {
      for (const pageNumber of selectedPages.pages) {
        const occurrenceCount =
          placementCounts.get(source.assetId)?.get(sourceCopyNumber)?.get(pageNumber) ?? 0;
        if (occurrenceCount !== 1) {
          errors.push({
            code: 'INVALID_LAYOUT',
            message: 'Every selected page copy must appear exactly once in the layout.',
          });
        }
      }
    }
  }
  if (layout.placements.some((placement) => !sources.has(placement.assetId))) {
    errors.push({
      code: 'UNKNOWN_SOURCE',
      message: 'A placement does not match a declared source document.',
    });
  }
  const groups = resolveSmartPaperOutputGroups(layout);
  for (const group of groups) {
    const sheets = new Map<number, Set<'front' | 'back'>>();
    for (const placement of group.placements) {
      const sides = sheets.get(placement.sheetNumber) ?? new Set<'front' | 'back'>();
      sides.add(placement.side);
      sheets.set(placement.sheetNumber, sides);
    }
    const sheetNumbers = Array.from(sheets.keys()).sort((a, b) => a - b);
    for (let index = 0; index < sheetNumbers.length; index++) {
      const sheetNumber = sheetNumbers[index]!;
      const sides = sheets.get(sheetNumber)!;
      if (sheetNumber !== index + 1 || !sides.has('front')) {
        errors.push({
          code: 'INVALID_LAYOUT',
          message: 'Layout sheets must be consecutive and include a front side.',
        });
        continue;
      }
      if (group.sides === 'double_sided' && index < sheetNumbers.length - 1 && !sides.has('back')) {
        errors.push({
          code: 'INVALID_LAYOUT',
          message: 'Only the last double-sided sheet may have an empty back side.',
        });
      }
    }
  }

  for (let index = 0; index < layout.placements.length; index++) {
    const placement = layout.placements[index]!;
    const group = resolveSmartPaperOutputGroups(layout).find(
      (candidate) => candidate.groupId === (placement.groupId ?? 'default')
    );
    const pageCount = sourcePageCounts.get(placement.assetId);
    const source = sources.get(placement.assetId);
    if (pageCount === undefined) {
      errors.push({
        code: 'UNKNOWN_SOURCE',
        message: 'A layout source does not belong to this order session.',
        placementIndex: index,
      });
      continue;
    }
    if (!source || placement.sourceCopyNumber > source.copies) {
      errors.push({
        code: 'INVALID_LAYOUT',
        message: 'A placement references an undeclared source copy.',
        placementIndex: index,
      });
      continue;
    }
    if (placement.pageNumber > pageCount) {
      errors.push({
        code: 'PAGE_OUT_OF_RANGE',
        message: 'A selected source page does not exist.',
        placementIndex: index,
      });
      continue;
    }
    if (!selectedPagesBySource.get(placement.assetId)?.has(placement.pageNumber)) {
      errors.push({
        code: 'INVALID_LAYOUT',
        message: 'A placement must use a page selected for its source document.',
        placementIndex: index,
      });
      continue;
    }
    if ((group?.sides ?? layout.sides) === 'single_sided' && placement.side === 'back') {
      errors.push({
        code: 'INVALID_LAYOUT',
        message: 'Back-side placements require double-sided printing.',
        placementIndex: index,
      });
      continue;
    }

    const size = getPlacementSize(placement);
    const paperWidthMm = group?.paperWidthMm ?? layout.paperWidthMm;
    const paperHeightMm = group?.paperHeightMm ?? layout.paperHeightMm;
    if (
      placement.xMm + size.widthMm > paperWidthMm ||
      placement.yMm + size.heightMm > paperHeightMm
    ) {
      errors.push({
        code: 'OUT_OF_BOUNDS',
        message: 'A placement extends beyond the selected paper size.',
        placementIndex: index,
      });
      continue;
    }

    for (let otherIndex = 0; otherIndex < index; otherIndex++) {
      const other = layout.placements[otherIndex]!;
      if ((other.groupId ?? 'default') !== (placement.groupId ?? 'default')) continue;
      if (other.sheetNumber !== placement.sheetNumber || other.side !== placement.side) continue;
      const otherSize = getPlacementSize(other);
      const overlaps =
        placement.xMm < other.xMm + otherSize.widthMm &&
        placement.xMm + size.widthMm > other.xMm &&
        placement.yMm < other.yMm + otherSize.heightMm &&
        placement.yMm + size.heightMm > other.yMm;
      if (overlaps) {
        errors.push({
          code: 'OVERLAP',
          message: 'Placements on the same side of a sheet cannot overlap.',
          placementIndex: index,
        });
        break;
      }
    }
  }

  return errors.length > 0 ? { valid: false, errors } : { valid: true, layout };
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

export function hashSmartPaperLayout(layout: SmartPaperLayout): string {
  const parsed = SmartPaperLayoutSchema.parse(layout);
  return createHash('sha256').update(JSON.stringify(parsed)).digest('hex');
}
