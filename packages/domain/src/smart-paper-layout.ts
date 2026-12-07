import { PhysicalLengthUnit, SmartPaperPlacement } from '@snapprint/contracts';

export interface SmartPaperSourceDocument {
  assetId: string;
  pageNumber: number;
  sourceCopyNumber?: number;
  widthMm: number;
  heightMm: number;
  dimensionsConfirmed: boolean;
  side?: 'front' | 'back';
}

export function convertLengthToMillimetres(value: number, unit: PhysicalLengthUnit): number {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error('Physical dimensions must be positive finite numbers.');
  }
  const factor = unit === 'in' ? 25.4 : unit === 'cm' ? 10 : 1;
  const result = Math.round(value * factor * 100) / 100;
  if (result > 2000) throw new Error('Physical dimensions exceed 2000 mm.');
  return result;
}

export function arrangeSmartPaperDocuments(
  paperWidthMm: number,
  paperHeightMm: number,
  documents: readonly SmartPaperSourceDocument[]
): SmartPaperPlacement[] {
  if (
    !Number.isFinite(paperWidthMm) ||
    !Number.isFinite(paperHeightMm) ||
    paperWidthMm <= 0 ||
    paperHeightMm <= 0
  ) {
    throw new Error('Paper dimensions must be positive finite numbers.');
  }
  if (documents.length === 0) return [];

  const cursors = new Map<
    'front' | 'back',
    {
      sheetNumber: number;
      xMm: number;
      yMm: number;
      rowHeightMm: number;
    }
  >();
  const result: SmartPaperPlacement[] = [];

  for (const document of documents) {
    if (!document.dimensionsConfirmed) {
      throw new Error('Confirm each document physical dimensions before arranging it.');
    }
    if (
      !Number.isInteger(document.pageNumber) ||
      document.pageNumber < 1 ||
      !Number.isFinite(document.widthMm) ||
      !Number.isFinite(document.heightMm) ||
      document.widthMm <= 0 ||
      document.heightMm <= 0
    ) {
      throw new Error('Document page and physical dimensions must be valid.');
    }

    const side = document.side ?? 'front';
    const cursor = cursors.get(side) ?? { sheetNumber: 1, xMm: 0, yMm: 0, rowHeightMm: 0 };
    const orientations = [
      { widthMm: document.widthMm, heightMm: document.heightMm, rotationDegrees: 0 as const },
      { widthMm: document.heightMm, heightMm: document.widthMm, rotationDegrees: 90 as const },
    ];
    let chosen = orientations.find(
      (size) =>
        cursor.xMm + size.widthMm <= paperWidthMm && cursor.yMm + size.heightMm <= paperHeightMm
    );
    if (!chosen) {
      cursor.xMm = 0;
      cursor.yMm += cursor.rowHeightMm;
      cursor.rowHeightMm = 0;
      chosen = orientations.find(
        (size) => size.widthMm <= paperWidthMm && cursor.yMm + size.heightMm <= paperHeightMm
      );
    }
    if (!chosen) {
      cursor.sheetNumber += 1;
      cursor.xMm = 0;
      cursor.yMm = 0;
      cursor.rowHeightMm = 0;
      chosen = orientations.find(
        (size) => size.widthMm <= paperWidthMm && size.heightMm <= paperHeightMm
      );
    }
    if (!chosen) throw new Error('A document does not fit on the selected paper size.');

    result.push({
      assetId: document.assetId,
      pageNumber: document.pageNumber,
      sourceCopyNumber: document.sourceCopyNumber ?? 1,
      sheetNumber: cursor.sheetNumber,
      side,
      xMm: cursor.xMm,
      yMm: cursor.yMm,
      widthMm: document.widthMm,
      heightMm: document.heightMm,
      rotationDegrees: chosen.rotationDegrees,
      dimensionsConfirmed: true,
    });
    cursor.xMm += chosen.widthMm;
    cursor.rowHeightMm = Math.max(cursor.rowHeightMm, chosen.heightMm);
    cursors.set(side, cursor);
  }
  return result;
}
