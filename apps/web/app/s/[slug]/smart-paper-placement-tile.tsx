'use client';

import React from 'react';
import { SmartPaperLayout } from '@snapprint/contracts';
import { getEffectivePlacementDimensions, ResizeCorner } from '@snapprint/domain';
import * as sg from './smart-paper-gesture-helpers';
import { getCropPreviewBoxStyle, getPlacementCanvasBoxStyle } from './smart-paper-ui-helpers';

type Placement = SmartPaperLayout['placements'][number];
export const RESIZE_HANDLE_MIN_SIZE_PX = sg.RESIZE_HANDLE_MIN_SIZE_PX;

interface Props {
  placement: Placement;
  filename: string;
  imgSrc?: string;
  paperWidthMm: number;
  paperHeightMm: number;
  isSelected: boolean;
  isGrayscale?: boolean;
  selectedTileRef?: React.Ref<HTMLDivElement>;
  compactResize: boolean;
  transientRotateDeltaDeg?: number;
  isOverlapping?: boolean;
  onSelect: () => void;
  onUpdate: (patch: Partial<Placement>) => void;
  onTilePointerDown: (e: React.PointerEvent) => void;
  onResizePointerDown: (e: React.PointerEvent, corner: ResizeCorner) => void;
  onImgAspect?: (ratio: number) => void;
}

export function SmartPaperPlacementTile(props: Props) {
  const { placement, filename, imgSrc, paperWidthMm, paperHeightMm, isSelected } = props;
  const { transientRotateDeltaDeg, isOverlapping, onSelect, onUpdate } = props;
  const { onTilePointerDown, onResizePointerDown, onImgAspect } = props;
  const { widthMm, heightMm } = getEffectivePlacementDimensions(placement);

  return (
    <div
      ref={isSelected ? props.selectedTileRef : undefined}
      role="button"
      tabIndex={0}
      aria-label={`Select ${filename} page ${placement.pageNumber}. Use arrow keys to move, R to rotate, plus and minus to resize.`}
      onClick={onSelect}
      onKeyDown={(e) => {
        const patch = sg.computePlacementKeyPatch(
          e.key,
          e.shiftKey,
          placement,
          paperWidthMm,
          paperHeightMm
        );
        if (!patch) return;
        e.preventDefault();
        onUpdate(patch);
      }}
      onPointerDown={onTilePointerDown}
      style={getPlacementCanvasBoxStyle(
        placement.xMm,
        placement.yMm,
        widthMm,
        heightMm,
        paperWidthMm,
        paperHeightMm,
        isSelected,
        transientRotateDeltaDeg,
        isOverlapping
      )}
    >
      <div className="sf-placement-clip">
        {imgSrc ? (
          <div style={sg.getRotatedPlacementInnerStyle(placement)}>
            <img
              src={imgSrc}
              alt={`${filename} page ${placement.pageNumber}`}
              draggable={false}
              onLoad={(e) => {
                const t = e.currentTarget;
                if (t.naturalWidth > 0 && t.naturalHeight > 0)
                  onImgAspect?.(t.naturalWidth / t.naturalHeight);
              }}
              style={{
                ...getCropPreviewBoxStyle(placement.crop),
                ...(placement.crop
                  ? { maxWidth: 'none', maxHeight: 'none' }
                  : { objectFit: 'contain' }),
                filter: props.isGrayscale ? 'grayscale(100%)' : 'none',
              }}
            />
          </div>
        ) : (
          <span className="sf-placement-fallback">
            {filename} · p.{placement.pageNumber}
          </span>
        )}
      </div>

      {isSelected &&
        !transientRotateDeltaDeg &&
        placement.frameMode !== 'standard_card' &&
        sg.RESIZE_CORNER_DEFS.filter((corner) => !props.compactResize || corner.id === 'se').map(
          (c) => (
            <div
              key={c.id}
              role="slider"
              aria-label={c.label}
              aria-valuenow={Math.round(placement.widthMm)}
              tabIndex={-1}
              className={c.cls}
              onPointerDown={(e) => onResizePointerDown(e, c.id)}
            >
              <span aria-hidden="true" className="sf-resize-handle-dot" />
            </div>
          )
        )}
    </div>
  );
}
