'use client';

import React from 'react';
import { SmartPaperLayout } from '@snapprint/contracts';
import { clampPlacementPosition } from '@snapprint/domain';

interface Props {
  filename: string;
  placement: SmartPaperLayout['placements'][number];
  placementIndex: number;
  paperWidthMm: number;
  paperHeightMm: number;
  isDuplex: boolean;
  onStartCrop?: () => void;
  onToggleCard?: (assetId: string) => void;
  onFrameCard?: (assetId: string) => void;
  updatePlacement: (index: number, patch: Partial<SmartPaperLayout['placements'][number]>) => void;
}

export function SmartPaperPlacementControls({
  filename,
  placement,
  placementIndex,
  paperWidthMm,
  paperHeightMm,
  isDuplex,
  onStartCrop,
  onToggleCard,
  onFrameCard,
  updatePlacement,
}: Props) {
  const isCard = placement.frameMode === 'standard_card';
  return (
    <div style={{ marginTop: 10 }}>
      <div style={{ fontSize: 12, color: '#475569', marginBottom: 6 }}>
        Selected item: <strong style={{ color: '#0f172a' }}>{filename}</strong>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        {!isCard && onStartCrop && (
          <button type="button" onClick={onStartCrop} className="sf-adjust-btn">
            Crop
          </button>
        )}
        {onToggleCard && (
          <button
            type="button"
            aria-pressed={isCard}
            onClick={() => onToggleCard(placement.assetId)}
            className={isCard ? 'sf-adjust-btn sf-adjust-btn--active' : 'sf-adjust-btn'}
          >
            Standard Card
          </button>
        )}
        {isCard && onFrameCard && (
          <button
            type="button"
            onClick={() => onFrameCard(placement.assetId)}
            className="sf-adjust-btn"
          >
            Frame Card
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            const nextRot = ((placement.rotationDegrees + 90) % 360) as 0 | 90 | 180 | 270;
            const next = { ...placement, rotationDegrees: nextRot };
            updatePlacement(placementIndex, {
              rotationDegrees: nextRot,
              ...clampPlacementPosition(next, paperWidthMm, paperHeightMm, next.xMm, next.yMm),
            });
          }}
          className="sf-adjust-btn"
        >
          Rotate 90°
        </button>
        {isDuplex && (
          <button
            type="button"
            onClick={() =>
              updatePlacement(placementIndex, {
                side: placement.side === 'front' ? 'back' : 'front',
              })
            }
            className="sf-adjust-btn"
          >
            Side: {placement.side === 'front' ? 'Front' : 'Back'}
          </button>
        )}
      </div>
    </div>
  );
}

export function SmartPaperSheetTabs({
  faces,
  faceIdx,
  onSelectFace,
}: {
  faces: ReadonlyArray<{
    groupId: string;
    groupLabel?: string;
    displayPageNumber?: number;
    sheetNumber: number;
    side: 'front' | 'back';
  }>;
  faceIdx: number;
  onSelectFace: (idx: number) => void;
}) {
  if (faces.length <= 1) return null;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
      {faces.map((f, i) => (
        <button
          key={`${f.groupId}-${f.sheetNumber}-${f.side}`}
          type="button"
          aria-pressed={i === faceIdx}
          onClick={() => onSelectFace(i)}
          className={i === faceIdx ? 'sf-adjust-btn sf-adjust-btn--active' : 'sf-adjust-btn'}
        >
          Page {f.displayPageNumber ?? f.sheetNumber}
          {f.groupLabel ? ` · ${f.groupLabel}` : ''}
        </button>
      ))}
    </div>
  );
}
