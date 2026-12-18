import type { PagesPerSheet, PrintableMarginsMm, PrintOrientation } from '@snapprint/contracts';
import { getPrintableAreaMm, ZERO_PRINTABLE_MARGINS_MM } from './print-geometry.js';

export const DEFAULT_NUP_CELL_GAP_MM = 3;

export interface NUpSlotLayout {
  slotIndex: number;
  col: number;
  row: number;
  xMm: number;
  yMmFromTop: number;
  widthMm: number;
  heightMm: number;
  boxPct: { leftPct: number; topPct: number; widthPct: number; heightPct: number };
}

export interface NUpFaceLayoutPlan {
  pagesPerSheet: PagesPerSheet;
  orientation: 'portrait' | 'landscape';
  cols: number;
  rows: number;
  sheetWidthMm: number;
  sheetHeightMm: number;
  printableBoxPct: { leftPct: number; topPct: number; widthPct: number; heightPct: number };
  hasReportedMargins: boolean;
  slots: NUpSlotLayout[];
}

export function normalizePagesPerSheet(raw?: number | null): PagesPerSheet {
  return raw === 2 || raw === 3 || raw === 4 ? raw : 1;
}

export function calculateNUpPrintedFaceCount(
  selectedPagesCount: number,
  rawPagesPerSheet?: number | null
): number {
  if (selectedPagesCount <= 0) return 0;
  return Math.ceil(selectedPagesCount / normalizePagesPerSheet(rawPagesPerSheet));
}

export function chunkPagesForNUp(
  selectedPages: readonly number[],
  rawPagesPerSheet?: number | null
): number[][] {
  const perSheet = normalizePagesPerSheet(rawPagesPerSheet);
  const chunks: number[][] = [];
  for (let i = 0; i < selectedPages.length; i += perSheet) {
    chunks.push(selectedPages.slice(i, i + perSheet));
  }
  return chunks;
}

export function resolveNUpGrid(
  pagesPerSheet: PagesPerSheet,
  sheetOrientation: 'portrait' | 'landscape'
): { cols: number; rows: number } {
  if (pagesPerSheet === 1) return { cols: 1, rows: 1 };
  if (pagesPerSheet === 2) {
    return sheetOrientation === 'landscape' ? { cols: 2, rows: 1 } : { cols: 1, rows: 2 };
  }
  // Both 3-up (leaving slot 4 empty) and 4-up use a balanced 2x2 grid.
  return { cols: 2, rows: 2 };
}

function measureGridCellFitScale(
  pagesPerSheet: PagesPerSheet,
  orientation: 'portrait' | 'landscape',
  contentWidthMm: number,
  contentHeightMm: number,
  basePaperWidthMm: number,
  basePaperHeightMm: number,
  portraitMargins: PrintableMarginsMm,
  cellGapMm: number
): number {
  const area = getPrintableAreaMm(
    basePaperWidthMm,
    basePaperHeightMm,
    orientation,
    portraitMargins
  );
  const { cols, rows } = resolveNUpGrid(pagesPerSheet, orientation);
  const cellW = Math.max(1, (area.printableWidthMm - cellGapMm * (cols - 1)) / cols);
  const cellH = Math.max(1, (area.printableHeightMm - cellGapMm * (rows - 1)) / rows);
  return Math.min(cellW / Math.max(0.01, contentWidthMm), cellH / Math.max(0.01, contentHeightMm));
}

export function resolveNUpSheetOrientation(input: {
  requested: PrintOrientation;
  pagesPerSheet: PagesPerSheet;
  contentWidthMm: number;
  contentHeightMm: number;
  basePaperWidthMm: number;
  basePaperHeightMm: number;
  portraitMargins?: PrintableMarginsMm;
  cellGapMm?: number;
}): 'portrait' | 'landscape' {
  if (input.requested === 'landscape') return 'landscape';
  if (input.requested === 'portrait') return 'portrait';
  const margins = input.portraitMargins ?? ZERO_PRINTABLE_MARGINS_MM;
  const gap = input.cellGapMm ?? DEFAULT_NUP_CELL_GAP_MM;
  const pScale = measureGridCellFitScale(
    input.pagesPerSheet,
    'portrait',
    input.contentWidthMm,
    input.contentHeightMm,
    input.basePaperWidthMm,
    input.basePaperHeightMm,
    margins,
    gap
  );
  const lScale = measureGridCellFitScale(
    input.pagesPerSheet,
    'landscape',
    input.contentWidthMm,
    input.contentHeightMm,
    input.basePaperWidthMm,
    input.basePaperHeightMm,
    margins,
    gap
  );
  return lScale > pScale + 1e-6 ? 'landscape' : 'portrait';
}

export function planNUpFaceLayout(input: {
  pagesPerSheet: PagesPerSheet;
  requestedOrientation: PrintOrientation;
  pageSizesMm: ReadonlyArray<{ widthMm: number; heightMm: number }>;
  basePaperWidthMm: number;
  basePaperHeightMm: number;
  portraitMargins?: PrintableMarginsMm;
  hasReportedMargins?: boolean;
  cellGapMm?: number;
}): NUpFaceLayoutPlan {
  const perSheet = normalizePagesPerSheet(input.pagesPerSheet);
  const ref = input.pageSizesMm[0] ?? {
    widthMm: input.basePaperWidthMm,
    heightMm: input.basePaperHeightMm,
  };
  const margins = input.portraitMargins ?? ZERO_PRINTABLE_MARGINS_MM;
  const gap = input.cellGapMm ?? DEFAULT_NUP_CELL_GAP_MM;
  const orientation = resolveNUpSheetOrientation({
    requested: input.requestedOrientation,
    pagesPerSheet: perSheet,
    contentWidthMm: ref.widthMm,
    contentHeightMm: ref.heightMm,
    basePaperWidthMm: input.basePaperWidthMm,
    basePaperHeightMm: input.basePaperHeightMm,
    portraitMargins: margins,
    cellGapMm: gap,
  });
  const area = getPrintableAreaMm(
    input.basePaperWidthMm,
    input.basePaperHeightMm,
    orientation,
    margins
  );
  const { cols, rows } = resolveNUpGrid(perSheet, orientation);
  const cellW = Math.max(1, (area.printableWidthMm - gap * (cols - 1)) / cols);
  const cellH = Math.max(1, (area.printableHeightMm - gap * (rows - 1)) / rows);

  const slots: NUpSlotLayout[] = input.pageSizesMm.slice(0, perSheet).map((page, idx) => {
    const row = Math.floor(idx / cols);
    const col = idx % cols;
    const wMm = Math.max(0.01, page.widthMm);
    const hMm = Math.max(0.01, page.heightMm);
    const fit = Math.min(cellW / wMm, cellH / hMm);
    const drawW = wMm * fit;
    const drawH = hMm * fit;
    const cellLeft = area.margins.leftMm + col * (cellW + gap);
    const cellTop = area.margins.topMm + row * (cellH + gap);
    const xMm = cellLeft + (cellW - drawW) / 2;
    const yMmFromTop = cellTop + (cellH - drawH) / 2;
    return {
      slotIndex: idx,
      col,
      row,
      xMm,
      yMmFromTop,
      widthMm: drawW,
      heightMm: drawH,
      boxPct: {
        leftPct: (xMm / area.sheetWidthMm) * 100,
        topPct: (yMmFromTop / area.sheetHeightMm) * 100,
        widthPct: (drawW / area.sheetWidthMm) * 100,
        heightPct: (drawH / area.sheetHeightMm) * 100,
      },
    };
  });

  return {
    pagesPerSheet: perSheet,
    orientation,
    cols,
    rows,
    sheetWidthMm: area.sheetWidthMm,
    sheetHeightMm: area.sheetHeightMm,
    printableBoxPct: {
      leftPct: (area.margins.leftMm / area.sheetWidthMm) * 100,
      topPct: (area.margins.topMm / area.sheetHeightMm) * 100,
      widthPct: (area.printableWidthMm / area.sheetWidthMm) * 100,
      heightPct: (area.printableHeightMm / area.sheetHeightMm) * 100,
    },
    hasReportedMargins: Boolean(input.hasReportedMargins),
    slots,
  };
}
