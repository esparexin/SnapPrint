import {
  SmartPaperCrop,
  SmartPaperPlacement,
  STANDARD_CARD_DIMENSIONS_MM,
} from '@snapprint/contracts';

const CARD_ASPECT = STANDARD_CARD_DIMENSIONS_MM.widthMm / STANDARD_CARD_DIMENSIONS_MM.heightMm;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function getBaseCardCropRatio(sourceWidth: number, sourceHeight: number) {
  const safeW = Number.isFinite(sourceWidth) && sourceWidth > 0 ? sourceWidth : CARD_ASPECT;
  const safeH = Number.isFinite(sourceHeight) && sourceHeight > 0 ? sourceHeight : 1;
  const sourceAspect = safeW / safeH;
  if (sourceAspect > CARD_ASPECT) {
    return { baseW: CARD_ASPECT / sourceAspect, baseH: 1 };
  }
  return { baseW: 1, baseH: sourceAspect / CARD_ASPECT };
}

export function computeStandardCardCrop(
  sourceWidth: number,
  sourceHeight: number,
  panX: number,
  panY: number,
  zoom: number
): SmartPaperCrop {
  const safeZoom = clamp(Number.isFinite(zoom) ? zoom : 1, 1, 4);
  const { baseW, baseH } = getBaseCardCropRatio(sourceWidth, sourceHeight);
  const widthRatio = Number((baseW / safeZoom).toFixed(6));
  const heightRatio = Number((baseH / safeZoom).toFixed(6));
  const maxX = Math.max(0, 1 - widthRatio);
  const maxY = Math.max(0, 1 - heightRatio);
  const normX = (clamp(Number.isFinite(panX) ? panX : 0, -1, 1) + 1) / 2;
  const normY = (clamp(Number.isFinite(panY) ? panY : 0, -1, 1) + 1) / 2;
  return {
    xRatio: Number((normX * maxX).toFixed(6)),
    yRatio: Number((normY * maxY).toFixed(6)),
    widthRatio,
    heightRatio,
  };
}

export function deriveStandardCardTransform(
  sourceWidth: number,
  sourceHeight: number,
  crop?: SmartPaperCrop
): { panX: number; panY: number; zoom: number } {
  if (!crop) return { panX: 0, panY: 0, zoom: 1 };
  const { baseW } = getBaseCardCropRatio(sourceWidth, sourceHeight);
  const zoom = clamp(baseW / Math.max(0.05, crop.widthRatio), 1, 4);
  const maxX = Math.max(0, 1 - crop.widthRatio);
  const maxY = Math.max(0, 1 - crop.heightRatio);
  const panX = maxX > 1e-6 ? clamp((crop.xRatio / maxX) * 2 - 1, -1, 1) : 0;
  const panY = maxY > 1e-6 ? clamp((crop.yRatio / maxY) * 2 - 1, -1, 1) : 0;
  return { panX, panY, zoom };
}

export function getEffectivePlacementDimensions(placement: SmartPaperPlacement): {
  widthMm: number;
  heightMm: number;
} {
  const quarterTurn = placement.rotationDegrees === 90 || placement.rotationDegrees === 270;
  return {
    widthMm: quarterTurn ? placement.heightMm : placement.widthMm,
    heightMm: quarterTurn ? placement.widthMm : placement.heightMm,
  };
}

export function clampPlacementPosition(
  placement: SmartPaperPlacement,
  paperWidthMm: number,
  paperHeightMm: number,
  nextX: number,
  nextY: number
): { xMm: number; yMm: number } {
  const { widthMm, heightMm } = getEffectivePlacementDimensions(placement);
  const maxX = Math.max(0, paperWidthMm - widthMm);
  const maxY = Math.max(0, paperHeightMm - heightMm);
  return {
    xMm: Number(clamp(nextX, 0, maxX).toFixed(2)),
    yMm: Number(clamp(nextY, 0, maxY).toFixed(2)),
  };
}

export function resizeVisualPlacement(
  placement: SmartPaperPlacement,
  paperWidthMm: number,
  paperHeightMm: number,
  scaleFactor: number
): { widthMm: number; heightMm: number } {
  if (placement.frameMode === 'standard_card') {
    return { widthMm: placement.widthMm, heightMm: placement.heightMm };
  }
  const quarterTurn = placement.rotationDegrees === 90 || placement.rotationDegrees === 270;
  const maxUnrotatedW = quarterTurn ? paperHeightMm - placement.yMm : paperWidthMm - placement.xMm;
  const maxUnrotatedH = quarterTurn ? paperWidthMm - placement.xMm : paperHeightMm - placement.yMm;
  const maxScale = Math.min(maxUnrotatedW / placement.widthMm, maxUnrotatedH / placement.heightMm);
  const minScale = Math.max(15 / placement.widthMm, 15 / placement.heightMm);
  const effectiveScale = clamp(scaleFactor, Math.min(minScale, 1), Math.max(1, maxScale));
  return {
    widthMm: Number((placement.widthMm * effectiveScale).toFixed(2)),
    heightMm: Number((placement.heightMm * effectiveScale).toFixed(2)),
  };
}
