import {
  CustomPaperUnit,
  POSTER_PAPER_CATALOGUE,
  PosterCustomDimensions,
  PosterOrientation,
  PosterPaperDefinition,
} from '@snapprint/contracts';
import { convertLengthToMillimetres, getPrintableAreaMm } from './print-geometry.js';

export const MIN_POSTER_DIMENSION_MM = 25;
export const RECOMMENDED_MIN_QR_MM = 20;
export const RECOMMENDED_MIN_SIDE_MM = 52;

export function getPosterPaperDefinition(paperId: string): PosterPaperDefinition | undefined {
  return POSTER_PAPER_CATALOGUE.find((item) => item.id === paperId);
}

export function resolvePosterSheetDimensionsMm(input: {
  paperId: string;
  orientation: PosterOrientation;
  custom?: Partial<PosterCustomDimensions>;
}): {
  widthMm: number;
  heightMm: number;
  paperLabel: string;
  isSquare: boolean;
  errors: string[];
} {
  if (input.paperId === 'custom') {
    const unit: CustomPaperUnit = input.custom?.unit ?? 'mm';
    const rawW = Number(input.custom?.width);
    const rawH = Number(input.custom?.height);
    if (!Number.isFinite(rawW) || rawW <= 0 || !Number.isFinite(rawH) || rawH <= 0) {
      return {
        widthMm: 210,
        heightMm: 297,
        paperLabel: 'Custom Size',
        isSquare: false,
        errors: ['Enter valid positive width and height dimensions.'],
      };
    }
    try {
      const wMm = convertLengthToMillimetres(rawW, unit);
      const hMm = convertLengthToMillimetres(rawH, unit);
      const minSide = Math.min(wMm, hMm);
      const errors =
        minSide < MIN_POSTER_DIMENSION_MM
          ? [`Minimum poster dimension is ${MIN_POSTER_DIMENSION_MM} mm for reliable QR scanning.`]
          : [];
      const isSquare = Math.abs(wMm - hMm) < 0.1;
      const area = getPrintableAreaMm(wMm, hMm, isSquare ? 'portrait' : input.orientation);
      return {
        widthMm: area.sheetWidthMm,
        heightMm: area.sheetHeightMm,
        paperLabel: `Custom (${rawW} × ${rawH} ${unit})`,
        isSquare,
        errors,
      };
    } catch (err) {
      return {
        widthMm: 210,
        heightMm: 297,
        paperLabel: 'Custom Size',
        isSquare: false,
        errors: [err instanceof Error ? err.message : 'Invalid custom dimensions.'],
      };
    }
  }

  const def = getPosterPaperDefinition(input.paperId) ?? getPosterPaperDefinition('A4')!;
  const isSquare = !def.supportsLandscape || Math.abs(def.widthMm - def.heightMm) < 0.1;
  const area = getPrintableAreaMm(
    def.widthMm,
    def.heightMm,
    isSquare ? 'portrait' : input.orientation
  );
  return {
    widthMm: area.sheetWidthMm,
    heightMm: area.sheetHeightMm,
    paperLabel: def.name,
    isSquare,
    errors: [],
  };
}

export function wrapPosterShopName(
  shopName: string,
  availableWidthMm: number,
  targetFontMm: number,
  maxLines = 3
): { lines: string[]; fontSizeMm: number } {
  const normalized = shopName.trim().replace(/\s+/g, ' ');
  if (!normalized) return { lines: [], fontSizeMm: targetFontMm };

  const minFontMm = Math.max(1.6, targetFontMm * 0.56);
  const lengthScale =
    normalized.length <= 18
      ? 1
      : normalized.length <= 32
        ? 0.88
        : normalized.length <= 48
          ? 0.76
          : 0.66;
  let fontSizeMm = Math.max(minFontMm, targetFontMm * lengthScale);

  const fitWithFont = (fontMm: number) => {
    const avgCharWidthMm = fontMm * 0.56;
    const maxChars = Math.max(10, Math.floor(availableWidthMm / avgCharWidthMm));
    const words = normalized.split(' ');
    const lines: string[] = [];
    let current = '';

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (candidate.length <= maxChars) {
        current = candidate;
        continue;
      }
      if (current) lines.push(current);
      if (word.length > maxChars) {
        let rest = word;
        while (rest.length > maxChars && lines.length < maxLines) {
          lines.push(`${rest.slice(0, maxChars - 1)}-`);
          rest = rest.slice(maxChars - 1);
        }
        current = rest;
      } else {
        current = word;
      }
      if (lines.length >= maxLines) break;
    }
    if (current && lines.length < maxLines) lines.push(current);
    else if (current && lines.length === maxLines) {
      const last = lines[maxLines - 1] ?? '';
      lines[maxLines - 1] =
        last.length >= maxChars ? `${last.slice(0, maxChars - 1)}…` : `${last}…`;
    }
    return lines.slice(0, maxLines);
  };

  let lines = fitWithFont(fontSizeMm);
  if (lines.length > 2 && fontSizeMm > minFontMm) {
    fontSizeMm = Math.max(minFontMm, fontSizeMm * 0.88);
    lines = fitWithFont(fontSizeMm);
  }
  return { lines, fontSizeMm: Math.round(fontSizeMm * 100) / 100 };
}
