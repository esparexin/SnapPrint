'use client';

import React from 'react';
import { SmartPaperLayout } from '@snapprint/contracts';
import { getEffectivePlacementDimensions } from '@snapprint/domain';
import {
  computePlacementKeyPatch,
  getRotatedPlacementInnerStyle,
} from './smart-paper-gesture-helpers';
import { getCropPreviewBoxStyle, getPlacementCanvasBoxStyle } from './smart-paper-ui-helpers';

type Placement = SmartPaperLayout['placements'][number];

interface Props {
  placement: Placement;
  index: number;
  filename: string;
  imgSrc?: string;
  paperWidthMm: number;
  paperHeightMm: number;
  isSelected: boolean;
  onSelect: () => void;
  onUpdate: (patch: Partial<Placement>) => void;
  onTilePointerDown: (e: React.PointerEvent) => void;
  onResizePointerDown: (e: React.PointerEvent) => void;
}

const RESIZE_STYLE: React.CSSProperties = {
  position: 'absolute',
  right: 0,
  bottom: 0,
  width: 22,
  height: 22,
  background: '#0284c7',
  color: '#fff',
  fontSize: 11,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: 'nwse-resize',
  borderTopLeftRadius: 4,
  touchAction: 'none',
};

export function SmartPaperPlacementTile({
  placement,
  index,
  filename,
  imgSrc,
  paperWidthMm,
  paperHeightMm,
  isSelected,
  onSelect,
  onUpdate,
  onTilePointerDown,
  onResizePointerDown,
}: Props) {
  const { widthMm, heightMm } = getEffectivePlacementDimensions(placement);
  return (
    <div
      key={`${placement.assetId}-${placement.pageNumber}-${placement.sourceCopyNumber}-${index}`}
      role="button"
      tabIndex={0}
      aria-label={`Select ${filename} page ${placement.pageNumber}. Use arrow keys to move or plus and minus to resize.`}
      onClick={onSelect}
      onKeyDown={(e) => {
        const patch = computePlacementKeyPatch(
          e.key,
          e.shiftKey,
          placement,
          paperWidthMm,
          paperHeightMm
        );
        if (patch) {
          e.preventDefault();
          onUpdate(patch);
        }
      }}
      onPointerDown={onTilePointerDown}
      style={getPlacementCanvasBoxStyle(
        placement.xMm,
        placement.yMm,
        widthMm,
        heightMm,
        paperWidthMm,
        paperHeightMm,
        isSelected
      )}
    >
      {imgSrc ? (
        <div style={getRotatedPlacementInnerStyle(placement)}>
          <img
            src={imgSrc}
            alt={`${filename} page ${placement.pageNumber}`}
            draggable={false}
            style={{
              ...getCropPreviewBoxStyle(placement.crop),
              objectFit: placement.crop ? undefined : 'contain',
            }}
          />
        </div>
      ) : (
        <span style={{ fontSize: 10, padding: 2, display: 'block', color: '#334155' }}>
          {filename} · p.{placement.pageNumber}
        </span>
      )}
      {isSelected && placement.frameMode !== 'standard_card' && (
        <div
          aria-label="Resize placement proportionally"
          onPointerDown={onResizePointerDown}
          style={RESIZE_STYLE}
        >
          ↘
        </div>
      )}
    </div>
  );
}
