import {
  SmartPaperCrop,
  SmartPaperPlacement,
  STANDARD_CARD_DIMENSIONS_MM,
} from '@snapprint/contracts';

const CARD_ASPECT = STANDARD_CARD_DIMENSIONS_MM.widthMm / STANDARD_CARD_DIMENSIONS_MM.heightMm;
const MIN_PLACEMENT_DIM_MM = 15;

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

export type ResizeCorner = 'nw' | 'sw' | 'se';

export function resizeVisualPlacementFromCorner(
  placement: SmartPaperPlacement,
  paperWidthMm: number,
  paperHeightMm: number,
  corner: ResizeCorner,
  dxMm: number,
  dyMm: number
): { xMm: number; yMm: number; widthMm: number; heightMm: number } {
  const eff = getEffectivePlacementDimensions(placement);
  if (placement.frameMode === 'standard_card') {
    return {
      xMm: placement.xMm,
      yMm: placement.yMm,
      widthMm: placement.widthMm,
      heightMm: placement.heightMm,
    };
  }
  const signedDx = corner === 'se' ? dxMm : -dxMm;
  const signedDy = corner === 'nw' ? -dyMm : dyMm;
  const diagSq = Math.max(1, eff.widthMm * eff.widthMm + eff.heightMm * eff.heightMm);
  const rawScale = Math.max(0.05, 1 + (signedDx * eff.widthMm + signedDy * eff.heightMm) / diagSq);

  const anchorX = corner === 'se' ? placement.xMm : placement.xMm + eff.widthMm;
  const anchorY = corner === 'nw' ? placement.yMm + eff.heightMm : placement.yMm;
  const maxEffW = corner === 'se' ? paperWidthMm - anchorX : anchorX;
  const maxEffH = corner === 'nw' ? anchorY : paperHeightMm - anchorY;
  const maxScale = Math.min(
    maxEffW / Math.max(0.01, eff.widthMm),
    maxEffH / Math.max(0.01, eff.heightMm)
  );
  const minScale = Math.max(15 / placement.widthMm, 15 / placement.heightMm);
  const scale = clamp(rawScale, Math.min(minScale, 1), Math.max(1, maxScale));

  const nextW = Number((placement.widthMm * scale).toFixed(2));
  const nextH = Number((placement.heightMm * scale).toFixed(2));
  const quarterTurn = placement.rotationDegrees === 90 || placement.rotationDegrees === 270;
  const nextEffW = quarterTurn ? nextH : nextW;
  const nextEffH = quarterTurn ? nextW : nextH;
  const nextX =
    corner === 'se'
      ? anchorX
      : Number(clamp(anchorX - nextEffW, 0, paperWidthMm - nextEffW).toFixed(2));
  const nextY =
    corner === 'nw'
      ? Number(clamp(anchorY - nextEffH, 0, paperHeightMm - nextEffH).toFixed(2))
      : anchorY;
  return { xMm: nextX, yMm: nextY, widthMm: nextW, heightMm: nextH };
}

export function rotatePlacementWithClamp(
  placement: SmartPaperPlacement,
  paperWidthMm: number,
  paperHeightMm: number,
  nextRotation: 0 | 90 | 180 | 270
): {
  rotationDegrees: 0 | 90 | 180 | 270;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
} {
  const prevEff = getEffectivePlacementDimensions(placement);
  const centerX = placement.xMm + prevEff.widthMm / 2;
  const centerY = placement.yMm + prevEff.heightMm / 2;
  const nextQuarter = nextRotation === 90 || nextRotation === 270;
  let nextW = placement.widthMm;
  let nextH = placement.heightMm;
  let nextEffW = nextQuarter ? nextH : nextW;
  let nextEffH = nextQuarter ? nextW : nextH;
  if (
    placement.frameMode !== 'standard_card' &&
    (nextEffW > paperWidthMm || nextEffH > paperHeightMm)
  ) {
    const shrink = Math.min(paperWidthMm / nextEffW, paperHeightMm / nextEffH);
    nextW = Number((nextW * shrink).toFixed(2));
    nextH = Number((nextH * shrink).toFixed(2));
    nextEffW = nextQuarter ? nextH : nextW;
    nextEffH = nextQuarter ? nextW : nextH;
  }
  const pos = clampPlacementPosition(
    { ...placement, rotationDegrees: nextRotation, widthMm: nextW, heightMm: nextH },
    paperWidthMm,
    paperHeightMm,
    centerX - nextEffW / 2,
    centerY - nextEffH / 2
  );
  return {
    rotationDegrees: nextRotation,
    xMm: pos.xMm,
    yMm: pos.yMm,
    widthMm: nextW,
    heightMm: nextH,
  };
}

export function applyCropToVisualPlacement(
  placement: SmartPaperPlacement,
  paperWidthMm: number,
  paperHeightMm: number,
  nextCrop: SmartPaperCrop | undefined,
  sourceAspect: number | undefined
): SmartPaperPlacement {
  if (placement.frameMode === 'standard_card') return { ...placement, crop: nextCrop };
  const prevWFrac = Math.max(0.05, placement.crop?.widthRatio ?? 1);
  const prevHFrac = Math.max(0.05, placement.crop?.heightRatio ?? 1);
  const nextWFrac = Math.max(0.05, nextCrop?.widthRatio ?? 1);
  const nextHFrac = Math.max(0.05, nextCrop?.heightRatio ?? 1);
  const hasAspect =
    typeof sourceAspect === 'number' && Number.isFinite(sourceAspect) && sourceAspect > 0;
  const fullW = placement.widthMm / prevWFrac;
  const fullH = placement.heightMm / prevHFrac;
  const baseW = hasAspect ? Math.sqrt(fullW * (fullH * sourceAspect)) : fullW;
  let rawW = baseW * nextWFrac;
  let rawH = hasAspect ? (baseW / sourceAspect) * nextHFrac : fullH * nextHFrac;
  if (rawW < MIN_PLACEMENT_DIM_MM || rawH < MIN_PLACEMENT_DIM_MM) {
    const up = Math.max(MIN_PLACEMENT_DIM_MM / rawW, MIN_PLACEMENT_DIM_MM / rawH);
    rawW *= up;
    rawH *= up;
  }
  const quarterTurn = placement.rotationDegrees === 90 || placement.rotationDegrees === 270;
  const maxW = quarterTurn ? paperHeightMm : paperWidthMm;
  const maxH = quarterTurn ? paperWidthMm : paperHeightMm;
  if (rawW > maxW || rawH > maxH) {
    const down = Math.min(maxW / rawW, maxH / rawH);
    rawW *= down;
    rawH *= down;
  }
  const widthMm = Number(Math.max(1, rawW).toFixed(2));
  const heightMm = Number(Math.max(1, rawH).toFixed(2));
  const pos = clampPlacementPosition(
    { ...placement, widthMm, heightMm },
    paperWidthMm,
    paperHeightMm,
    placement.xMm,
    placement.yMm
  );
  return { ...placement, ...pos, widthMm, heightMm, crop: nextCrop };
}
