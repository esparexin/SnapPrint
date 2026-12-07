import { STANDARD_PAPER_CATALOGUE, SmartPaperLayout } from '@snapprint/contracts';
import { convertLengthToMillimetres } from '@snapprint/domain';
import { Db } from 'mongodb';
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
  db: Db,
  studioId: string,
  layout: SmartPaperLayout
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

  const sizes = await listCustomPaperSizes(db, studioId);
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
