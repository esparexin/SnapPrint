'use client';

import React from 'react';
import { SmartPaperLayout } from '@snapprint/contracts';
import { clampPlacementPosition } from '@snapprint/domain';

interface Props {
  placement: SmartPaperLayout['placements'][number];
  placementIndex: number;
  paperWidthMm: number;
  paperHeightMm: number;
  isDuplex: boolean;
  onStartCrop?: () => void;
  updatePlacement: (index: number, patch: Partial<SmartPaperLayout['placements'][number]>) => void;
}

export function SmartPaperPlacementControls({
  placement,
  placementIndex,
  paperWidthMm,
  paperHeightMm,
  isDuplex,
  onStartCrop,
  updatePlacement,
}: Props) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10, alignItems: 'center' }}>
      {placement.frameMode !== 'standard_card' && onStartCrop && (
        <button type="button" onClick={onStartCrop} style={{ minHeight: 44, padding: '0 12px' }}>
          Crop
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
        style={{ minHeight: 44, padding: '0 12px' }}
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
          style={{ minHeight: 44, padding: '0 12px' }}
        >
          Side: {placement.side === 'front' ? 'Front' : 'Back'}
        </button>
      )}
    </div>
  );
}

export function SmartPaperSheetTabs({
  faces,
  faceIdx,
  onSelectFace,
}: {
  faces: ReadonlyArray<{ groupId: string; sheetNumber: number; side: 'front' | 'back' }>;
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
          style={{
            minHeight: 44,
            padding: '0 10px',
            borderRadius: 6,
            background: i === faceIdx ? '#e0f2fe' : '#f8fafc',
            border: `1px solid ${i === faceIdx ? '#0284c7' : '#cbd5e1'}`,
          }}
        >
          Sheet {f.sheetNumber} · {f.side === 'back' ? 'Back' : 'Front'}
        </button>
      ))}
    </div>
  );
}
