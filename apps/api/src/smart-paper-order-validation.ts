import {
  OrderRecord,
  OrderSubmissionRequest,
  STANDARD_PAPER_CATALOGUE,
  SmartPaperLayout,
} from '@snapprint/contracts';
import { convertLengthToMillimetres } from '@snapprint/domain';
import { listCustomPaperSizes } from './repositories/custom-paper-size.repository.js';

export class SmartPaperOrderError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string
  ) {
    super(message);
  }
}

function dimensionsMatch(
  expected: { widthMm: number; heightMm: number },
  actual: { widthMm: number; heightMm: number }
): boolean {
  const direct =
    Math.abs(expected.widthMm - actual.widthMm) <= 0.01 &&
    Math.abs(expected.heightMm - actual.heightMm) <= 0.01;
  const rotated =
    Math.abs(expected.widthMm - actual.heightMm) <= 0.01 &&
    Math.abs(expected.heightMm - actual.widthMm) <= 0.01;
  return direct || rotated;
}

export async function verifySmartPaperDimensions(
  layout: SmartPaperLayout,
  getCustomSizes: () => ReturnType<typeof listCustomPaperSizes>
): Promise<void> {
  const actual = { widthMm: layout.paperWidthMm, heightMm: layout.paperHeightMm };
  const standard = STANDARD_PAPER_CATALOGUE.find((size) => size.id === layout.paperSize);
  if (standard) {
    if (!dimensionsMatch(standard, actual)) {
      throw new SmartPaperOrderError(
        422,
        'PAPER_DIMENSIONS_MISMATCH',
        'Paper dimensions do not match the selected paper size.'
      );
    }
    return;
  }

  const sizes = await getCustomSizes();
  const custom = sizes.find((size) => size.id === layout.paperSize && size.isEnabled);
  if (!custom) {
    throw new SmartPaperOrderError(
      422,
      'PAPER_SIZE_UNAVAILABLE',
      'The selected custom paper size is not available.'
    );
  }
  const expected = {
    widthMm: convertLengthToMillimetres(custom.width, custom.unit),
    heightMm: convertLengthToMillimetres(custom.height, custom.unit),
  };
  if (!dimensionsMatch(expected, actual)) {
    throw new SmartPaperOrderError(
      422,
      'PAPER_DIMENSIONS_MISMATCH',
      'Paper dimensions do not match the selected paper size.'
    );
  }
}

export function hasConflictingOrderPayload(
  existing: OrderRecord,
  sessionId: string,
  payload: OrderSubmissionRequest
): boolean {
  if (existing.sessionId !== sessionId) return true;
  if (
    (existing.customerName ?? '') !== (payload.customerName?.trim() ?? '') ||
    (existing.customerPhone ?? '') !== (payload.customerPhone?.trim() ?? '') ||
    (existing.notes ?? '') !== (payload.notes?.trim() ?? '')
  ) {
    return true;
  }
  if (payload.smartPaperLayout || existing.smartPaperLayout) {
    return (
      JSON.stringify(existing.smartPaperLayout?.layout ?? null) !==
      JSON.stringify(payload.smartPaperLayout ?? null)
    );
  }
  if (existing.items.length !== payload.items.length) return true;
  return existing.items.some((item, i) => {
    const req = payload.items[i]!;
    const isPrecomposedNUp = Boolean(item.outputHashSha256 && (item.pagesPerSheet ?? 1) > 1);
    return (
      (!isPrecomposedNUp && item.assetId !== req.assetId) ||
      item.paperSize !== req.paperSize ||
      item.colorMode !== req.colorMode ||
      item.sides !== req.sides ||
      (!isPrecomposedNUp && item.orientation !== req.orientation) ||
      (!isPrecomposedNUp && item.scaling !== req.scaling) ||
      item.pageSelection !== req.pageSelection ||
      (item.pagesPerSheet ?? 1) !== (req.pagesPerSheet ?? 1) ||
      item.copies !== req.copies
    );
  });
}
