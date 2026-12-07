import { PaperSize, PrintOrientation, STANDARD_PAPER_CATALOGUE } from '@snapprint/contracts';

export interface PhysicalDimensions {
  widthMm: number;
  heightMm: number;
  widthInches: number;
  heightInches: number;
}

export const PAPER_DIMENSIONS: Record<string, PhysicalDimensions> = Object.fromEntries(
  STANDARD_PAPER_CATALOGUE.map((size) => [
    size.id,
    {
      widthMm: size.widthMm,
      heightMm: size.heightMm,
      widthInches: size.widthIn,
      heightInches: size.heightIn,
    },
  ])
);

export interface FitGeometryResult {
  paperSize: PaperSize;
  paperWidthMm: number;
  paperHeightMm: number;
  scaleFactor: number;
  effectiveWidthMm: number;
  effectiveHeightMm: number;
  orientation: 'portrait' | 'landscape';
}

/**
 * Calculates fit-to-page geometry maintaining aspect ratio without distortion.
 */
export function calculateFitGeometry(
  sourceWidthPx: number,
  sourceHeightPx: number,
  paperSize: PaperSize = 'A4',
  desiredOrientation: PrintOrientation = 'portrait',
  customDimensions?: PhysicalDimensions
): FitGeometryResult {
  const paper = customDimensions || PAPER_DIMENSIONS[paperSize] || PAPER_DIMENSIONS.A4;
  let targetWidth = paper.widthMm;
  let targetHeight = paper.heightMm;

  let orientation: 'portrait' | 'landscape' =
    desiredOrientation === 'landscape' ? 'landscape' : 'portrait';

  if (desiredOrientation === 'auto') {
    orientation = sourceWidthPx > sourceHeightPx ? 'landscape' : 'portrait';
  }

  if (orientation === 'landscape') {
    targetWidth = paper.heightMm;
    targetHeight = paper.widthMm;
  }

  const widthScale = targetWidth / sourceWidthPx;
  const heightScale = targetHeight / sourceHeightPx;
  const scaleFactor = Math.min(widthScale, heightScale);

  const effectiveWidthMm = Math.round(sourceWidthPx * scaleFactor * 100) / 100;
  const effectiveHeightMm = Math.round(sourceHeightPx * scaleFactor * 100) / 100;

  return {
    paperSize,
    paperWidthMm: targetWidth,
    paperHeightMm: targetHeight,
    scaleFactor,
    effectiveWidthMm,
    effectiveHeightMm,
    orientation,
  };
}
