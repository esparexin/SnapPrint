import { PosterSheetTarget, STANDARD_PAPER_CATALOGUE } from '@snapprint/contracts';
import { getPrintableAreaMm } from './print-geometry.js';

export interface PosterTilePlacement {
  index: number;
  col: number;
  row: number;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
}

export interface PosterSheetTilingPlan {
  target: PosterSheetTarget;
  targetLabel: string;
  sheetWidthMm: number;
  sheetHeightMm: number;
  sheetOrientation: 'portrait' | 'landscape';
  cols: number;
  rows: number;
  countPerSheet: number;
  tiles: PosterTilePlacement[];
}

const SHEET_LABELS: Record<Exclude<PosterSheetTarget, 'single'>, string> = {
  A4: 'A4 Sheet',
  A3: 'A3 Sheet',
  letter: 'Letter Sheet',
};

function computeGridFit(
  tileW: number,
  tileH: number,
  sheetW: number,
  sheetH: number,
  marginMm: number,
  gapMm: number
): { cols: number; rows: number } {
  const usableW = Math.max(0, sheetW - marginMm * 2);
  const usableH = Math.max(0, sheetH - marginMm * 2);
  if (tileW > usableW + 0.01 || tileH > usableH + 0.01) {
    return { cols: 0, rows: 0 };
  }
  const cols = Math.floor((usableW + gapMm) / (tileW + gapMm));
  const rows = Math.floor((usableH + gapMm) / (tileH + gapMm));
  return { cols: Math.max(0, cols), rows: Math.max(0, rows) };
}

export function getAvailablePosterSheetTargets(
  tileWidthMm: number,
  tileHeightMm: number
): Array<{ target: PosterSheetTarget; label: string; countPerSheet: number }> {
  const targets: Array<{ target: PosterSheetTarget; label: string; countPerSheet: number }> = [
    { target: 'single', label: 'Single Poster (Exact Size)', countPerSheet: 1 },
  ];

  for (const sheetId of ['A4', 'A3', 'letter'] as const) {
    const plan = planPosterSheetTiling({
      target: sheetId,
      tileWidthMm,
      tileHeightMm,
    });
    if (plan.countPerSheet >= 2) {
      targets.push({
        target: sheetId,
        label: `${plan.countPerSheet} per ${SHEET_LABELS[sheetId]}`,
        countPerSheet: plan.countPerSheet,
      });
    }
  }
  return targets;
}

export function planPosterSheetTiling(input: {
  target: PosterSheetTarget;
  tileWidthMm: number;
  tileHeightMm: number;
  marginMm?: number;
  gapMm?: number;
}): PosterSheetTilingPlan {
  if (input.target === 'single') {
    return {
      target: 'single',
      targetLabel: 'Single Poster',
      sheetWidthMm: input.tileWidthMm,
      sheetHeightMm: input.tileHeightMm,
      sheetOrientation: input.tileWidthMm > input.tileHeightMm ? 'landscape' : 'portrait',
      cols: 1,
      rows: 1,
      countPerSheet: 1,
      tiles: [
        {
          index: 0,
          col: 0,
          row: 0,
          xMm: 0,
          yMm: 0,
          widthMm: input.tileWidthMm,
          heightMm: input.tileHeightMm,
        },
      ],
    };
  }

  const def = STANDARD_PAPER_CATALOGUE.find((item) => item.id === input.target)!;
  const marginMm = input.marginMm ?? 5;
  const gapMm = input.gapMm ?? 4;

  const portraitArea = getPrintableAreaMm(def.widthMm, def.heightMm, 'portrait');
  const landscapeArea = getPrintableAreaMm(def.widthMm, def.heightMm, 'landscape');

  const pFit = computeGridFit(
    input.tileWidthMm,
    input.tileHeightMm,
    portraitArea.sheetWidthMm,
    portraitArea.sheetHeightMm,
    marginMm,
    gapMm
  );
  const lFit = computeGridFit(
    input.tileWidthMm,
    input.tileHeightMm,
    landscapeArea.sheetWidthMm,
    landscapeArea.sheetHeightMm,
    marginMm,
    gapMm
  );

  const pCount = pFit.cols * pFit.rows;
  const lCount = lFit.cols * lFit.rows;
  const useLandscape = lCount > pCount;
  const area = useLandscape ? landscapeArea : portraitArea;
  const fit = useLandscape ? lFit : pFit;

  if (fit.cols === 0 || fit.rows === 0) {
    return planPosterSheetTiling({
      target: 'single',
      tileWidthMm: input.tileWidthMm,
      tileHeightMm: input.tileHeightMm,
    });
  }

  const totalGridW = fit.cols * input.tileWidthMm + (fit.cols - 1) * gapMm;
  const totalGridH = fit.rows * input.tileHeightMm + (fit.rows - 1) * gapMm;
  const startX = (area.sheetWidthMm - totalGridW) / 2;
  const startY = (area.sheetHeightMm - totalGridH) / 2;

  const tiles: PosterTilePlacement[] = [];
  for (let row = 0; row < fit.rows; row++) {
    for (let col = 0; col < fit.cols; col++) {
      tiles.push({
        index: row * fit.cols + col,
        col,
        row,
        xMm: Math.round((startX + col * (input.tileWidthMm + gapMm)) * 100) / 100,
        yMm: Math.round((startY + row * (input.tileHeightMm + gapMm)) * 100) / 100,
        widthMm: input.tileWidthMm,
        heightMm: input.tileHeightMm,
      });
    }
  }

  return {
    target: input.target,
    targetLabel: SHEET_LABELS[input.target],
    sheetWidthMm: area.sheetWidthMm,
    sheetHeightMm: area.sheetHeightMm,
    sheetOrientation: useLandscape ? 'landscape' : 'portrait',
    cols: fit.cols,
    rows: fit.rows,
    countPerSheet: tiles.length,
    tiles,
  };
}
