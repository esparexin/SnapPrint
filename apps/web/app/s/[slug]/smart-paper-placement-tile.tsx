'use client';

import React, { useRef } from 'react';
import { SmartPaperLayout } from '@snapprint/contracts';
import { getEffectivePlacementDimensions, ResizeCorner } from '@snapprint/domain';
import * as sg from './smart-paper-gesture-helpers';
import { getCropPreviewBoxStyle, getPlacementCanvasBoxStyle } from './smart-paper-ui-helpers';

type Placement = SmartPaperLayout['placements'][number];
export const RESIZE_HANDLE_MIN_SIZE_PX = sg.RESIZE_HANDLE_MIN_SIZE_PX;

interface Props {
  placement: Placement;
  index: number;
  filename: string;
  imgSrc?: string;
  paperWidthMm: number;
  paperHeightMm: number;
  isSelected: boolean;
  isGrayscale?: boolean;
  canRemove: boolean;
  transientRotateDeltaDeg?: number;
  isOverlapping?: boolean;
  onSelect: () => void;
  onUpdate: (patch: Partial<Placement>) => void;
  onRemove: () => void;
  onTilePointerDown: (e: React.PointerEvent) => void;
  onResizePointerDown: (e: React.PointerEvent, corner: ResizeCorner) => void;
  onRotatePointerDown: (e: React.PointerEvent, tileEl: HTMLElement | null) => void;
  onImgAspect?: (ratio: number) => void;
}

export function SmartPaperPlacementTile(props: Props) {
  const { placement, filename, imgSrc, paperWidthMm, paperHeightMm, isSelected } = props;
  const { canRemove, transientRotateDeltaDeg, isOverlapping, onSelect, onUpdate, onRemove } = props;
  const { onTilePointerDown, onResizePointerDown, onRotatePointerDown, onImgAspect } = props;
  const tileRef = useRef<HTMLDivElement>(null);
  const { widthMm, heightMm } = getEffectivePlacementDimensions(placement);

  return (
    <div
      ref={tileRef}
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

      {isSelected && (
        <>
          <button
            type="button"
            aria-label="Drag to rotate image"
            title="Rotate"
            className="sf-rotate-handle"
            onPointerDown={(e) => onRotatePointerDown(e, tileRef.current)}
            onClick={(e) => e.stopPropagation()}
          >
            <span aria-hidden="true" className="sf-rotate-handle-dot">
              ↻
            </span>
          </button>
          <button
            type="button"
            aria-label={`Remove ${filename} from sheet`}
            title="Remove"
            disabled={!canRemove}
            className="sf-tile-delete-btn"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => (e.stopPropagation(), onRemove())}
          >
            <span aria-hidden="true" className="sf-tile-delete-dot">
              ×
            </span>
          </button>
          {placement.frameMode !== 'standard_card' &&
            sg.RESIZE_CORNER_DEFS.map((c) => (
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
            ))}
        </>
      )}
    </div>
  );
}
