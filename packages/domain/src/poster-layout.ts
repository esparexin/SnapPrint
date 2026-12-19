import { PosterCustomDimensions, PosterOrientation } from '@snapprint/contracts';
import {
  RECOMMENDED_MIN_QR_MM,
  RECOMMENDED_MIN_SIDE_MM,
  resolvePosterSheetDimensionsMm,
  wrapPosterShopName,
} from './poster-dimensions.js';

export interface PosterRectMm {
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
}

export interface PosterLayoutModel {
  paperId: string;
  paperLabel: string;
  orientation: PosterOrientation;
  isSquare: boolean;
  sheetWidthMm: number;
  sheetHeightMm: number;
  paddingMm: number;
  borderRadiusMm: number;
  headerRect: PosterRectMm;
  pitchRect: PosterRectMm;
  qrBoxRect: PosterRectMm;
  qrSizeMm: number;
  scanRect: PosterRectMm;
  footerRect: PosterRectMm;
  shopNameLines: string[];
  shopNameFontMm: number;
  headlineFontMm: number;
  subheadlineFontMm: number;
  scanFontMm: number;
  formatsFontMm: number;
  footerBrandFontMm: number;
  supportFontMm: number;
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

function buildWarnings(w: number, h: number, minSide: number, qrSizeMm: number): string[] {
  if (minSide >= RECOMMENDED_MIN_SIDE_MM && qrSizeMm >= RECOMMENDED_MIN_QR_MM) return [];
  return [
    `Small format (${Math.round(w)} × ${Math.round(h)} mm): QR size is ${qrSizeMm.toFixed(1)} mm. Recommend at least ${RECOMMENDED_MIN_SIDE_MM} mm short edge or multi-up printing on A4.`,
  ];
}

export function computePosterLayoutModel(input: {
  paperId: string;
  orientation: PosterOrientation;
  shopName: string;
  custom?: Partial<PosterCustomDimensions>;
}): PosterLayoutModel {
  const resolved = resolvePosterSheetDimensionsMm(input);
  const w = resolved.widthMm;
  const h = resolved.heightMm;
  const minSide = Math.min(w, h);
  const isLandscape = !resolved.isSquare && w > h;
  const paddingMm = Math.max(1, Math.min(14, minSide * 0.045));
  const borderRadiusMm = Math.max(0.6, Math.min(5, minSide * 0.015));
  const innerW = Math.max(6, w - paddingMm * 2);

  if (isLandscape) {
    const headerH = Math.max(3.5, h * 0.165);
    const footerH = Math.max(3, h * 0.13);
    const bodyTop = headerH + paddingMm * 0.75;
    const bodyH = Math.max(6, h - headerH - footerH - paddingMm * 1.5);
    const leftW = innerW * 0.43;
    const rightW = innerW - leftW - paddingMm * 0.85;
    const qrBoxSide = Math.min(rightW, bodyH);
    const qrInset = Math.max(0.4, qrBoxSide * 0.035);
    const qrSizeMm = Math.round((qrBoxSide - qrInset * 2) * 100) / 100;
    const pitchH = bodyH * 0.48;
    const scanH = bodyH * 0.44;
    const wrapped = wrapPosterShopName(input.shopName, innerW * 0.96, headerH * 0.34, 2);

    return {
      paperId: input.paperId,
      paperLabel: resolved.paperLabel,
      orientation: 'landscape',
      isSquare: resolved.isSquare,
      sheetWidthMm: w,
      sheetHeightMm: h,
      paddingMm,
      borderRadiusMm,
      headerRect: { xMm: 0, yMm: 0, widthMm: w, heightMm: headerH },
      pitchRect: { xMm: paddingMm, yMm: bodyTop, widthMm: leftW, heightMm: pitchH },
      qrBoxRect: {
        xMm: paddingMm + leftW + paddingMm * 0.85 + (rightW - qrBoxSide) / 2,
        yMm: bodyTop + (bodyH - qrBoxSide) / 2,
        widthMm: qrBoxSide,
        heightMm: qrBoxSide,
      },
      qrSizeMm,
      scanRect: {
        xMm: paddingMm,
        yMm: bodyTop + bodyH - scanH,
        widthMm: leftW,
        heightMm: scanH,
      },
      footerRect: { xMm: 0, yMm: h - footerH, widthMm: w, heightMm: footerH },
      shopNameLines: wrapped.lines,
      shopNameFontMm: wrapped.fontSizeMm,
      headlineFontMm: Math.round(Math.min(leftW * 0.115, pitchH * 0.34) * 100) / 100,
      subheadlineFontMm: Math.round(Math.min(leftW * 0.068, pitchH * 0.21) * 100) / 100,
      scanFontMm: Math.round(Math.min(leftW * 0.095, scanH * 0.34) * 100) / 100,
      formatsFontMm: Math.round(Math.min(leftW * 0.062, scanH * 0.22) * 100) / 100,
      footerBrandFontMm: Math.round(footerH * 0.32 * 100) / 100,
      supportFontMm: Math.round(footerH * 0.28 * 100) / 100,
      isValid: resolved.errors.length === 0,
      errors: resolved.errors,
      warnings: buildWarnings(w, h, minSide, qrSizeMm),
    };
  }

  const headerH = Math.max(3.5, h * 0.165);
  const pitchH = Math.max(2.5, h * 0.1);
  const scanH = Math.max(2.5, h * 0.11);
  const footerH = Math.max(2.5, h * 0.1);
  const gap = Math.max(0.5, h * 0.016);
  const qrAvailH = Math.max(6, h - headerH - pitchH - scanH - footerH - gap * 4);
  const qrBoxSide = Math.min(innerW * 0.94, qrAvailH);
  const qrInset = Math.max(0.4, qrBoxSide * 0.035);
  const qrSizeMm = Math.round((qrBoxSide - qrInset * 2) * 100) / 100;
  const wrapped = wrapPosterShopName(input.shopName, innerW * 0.96, headerH * 0.3, 3);

  return {
    paperId: input.paperId,
    paperLabel: resolved.paperLabel,
    orientation: 'portrait',
    isSquare: resolved.isSquare,
    sheetWidthMm: w,
    sheetHeightMm: h,
    paddingMm,
    borderRadiusMm,
    headerRect: { xMm: 0, yMm: 0, widthMm: w, heightMm: headerH },
    pitchRect: { xMm: paddingMm, yMm: headerH + gap, widthMm: innerW, heightMm: pitchH },
    qrBoxRect: {
      xMm: (w - qrBoxSide) / 2,
      yMm: headerH + gap + pitchH + gap + (qrAvailH - qrBoxSide) / 2,
      widthMm: qrBoxSide,
      heightMm: qrBoxSide,
    },
    qrSizeMm,
    scanRect: {
      xMm: paddingMm,
      yMm: h - footerH - gap - scanH,
      widthMm: innerW,
      heightMm: scanH,
    },
    footerRect: { xMm: 0, yMm: h - footerH, widthMm: w, heightMm: footerH },
    shopNameLines: wrapped.lines,
    shopNameFontMm: wrapped.fontSizeMm,
    headlineFontMm: Math.round(Math.min(innerW * 0.095, pitchH * 0.44) * 100) / 100,
    subheadlineFontMm: Math.round(Math.min(innerW * 0.056, pitchH * 0.27) * 100) / 100,
    scanFontMm: Math.round(Math.min(innerW * 0.082, scanH * 0.36) * 100) / 100,
    formatsFontMm: Math.round(Math.min(innerW * 0.052, scanH * 0.24) * 100) / 100,
    footerBrandFontMm: Math.round(footerH * 0.31 * 100) / 100,
    supportFontMm: Math.round(footerH * 0.27 * 100) / 100,
    isValid: resolved.errors.length === 0,
    errors: resolved.errors,
    warnings: buildWarnings(w, h, minSide, qrSizeMm),
  };
}
