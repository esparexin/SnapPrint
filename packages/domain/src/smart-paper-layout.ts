import {
  CustomPaperUnit,
  PrintableMarginsMm,
  SmartPaperCrop,
  SmartPaperFrameMode,
  SmartPaperPlacement,
  STANDARD_CARD_DIMENSIONS_MM,
} from '@snapprint/contracts';

export interface SmartPaperSourceDocument {
  assetId: string;
  pageNumber: number;
  sourceCopyNumber?: number;
  widthMm: number;
  heightMm: number;
  frameMode?: SmartPaperFrameMode;
  crop?: SmartPaperCrop;
  dimensionsConfirmed?: boolean;
  side?: 'front' | 'back';
}

export function convertLengthToMillimetres(value: number, unit: CustomPaperUnit): number {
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
  documents: readonly SmartPaperSourceDocument[],
  printableMargins?: PrintableMarginsMm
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

  const minX = printableMargins?.leftMm ?? 0;
  const minY = printableMargins?.topMm ?? 0;
  const maxX = paperWidthMm - (printableMargins?.rightMm ?? 0);
  const maxY = paperHeightMm - (printableMargins?.bottomMm ?? 0);
  const eps = 0.01;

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
    const targetWidthMm =
      document.frameMode === 'standard_card'
        ? STANDARD_CARD_DIMENSIONS_MM.widthMm
        : document.widthMm;
    const targetHeightMm =
      document.frameMode === 'standard_card'
        ? STANDARD_CARD_DIMENSIONS_MM.heightMm
        : document.heightMm;
    if (
      !Number.isInteger(document.pageNumber) ||
      document.pageNumber < 1 ||
      !Number.isFinite(targetWidthMm) ||
      !Number.isFinite(targetHeightMm) ||
      targetWidthMm <= 0 ||
      targetHeightMm <= 0
    ) {
      throw new Error('Document page and layout dimensions must be valid.');
    }

    const side = document.side ?? 'front';
    const cursor = cursors.get(side) ?? { sheetNumber: 1, xMm: minX, yMm: minY, rowHeightMm: 0 };
    const orientations = [
      { widthMm: targetWidthMm, heightMm: targetHeightMm, rotationDegrees: 0 as const },
      { widthMm: targetHeightMm, heightMm: targetWidthMm, rotationDegrees: 90 as const },
    ];
    let chosen = orientations.find(
      (size) => cursor.xMm + size.widthMm <= maxX + eps && cursor.yMm + size.heightMm <= maxY + eps
    );
    if (!chosen) {
      cursor.xMm = minX;
      cursor.yMm += cursor.rowHeightMm;
      cursor.rowHeightMm = 0;
      chosen = orientations.find(
        (size) => minX + size.widthMm <= maxX + eps && cursor.yMm + size.heightMm <= maxY + eps
      );
    }
    if (!chosen) {
      cursor.sheetNumber += 1;
      cursor.xMm = minX;
      cursor.yMm = minY;
      cursor.rowHeightMm = 0;
      chosen = orientations.find(
        (size) => minX + size.widthMm <= maxX + eps && minY + size.heightMm <= maxY + eps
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
      widthMm: targetWidthMm,
      heightMm: targetHeightMm,
      rotationDegrees: chosen.rotationDegrees,
      ...(document.frameMode ? { frameMode: document.frameMode } : {}),
      ...(document.crop ? { crop: document.crop } : {}),
      ...(document.dimensionsConfirmed !== undefined
        ? { dimensionsConfirmed: document.dimensionsConfirmed }
        : {}),
    });
    cursor.xMm += chosen.widthMm;
    cursor.rowHeightMm = Math.max(cursor.rowHeightMm, chosen.heightMm);
    cursors.set(side, cursor);
  }
  return result;
}
