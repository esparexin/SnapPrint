'use client';

import React from 'react';
import { SmartPaperLayout } from '@snapprint/contracts';
import { clampPlacementPosition, resizeVisualPlacement } from '@snapprint/domain';

interface Props {
  placement: SmartPaperLayout['placements'][number];
  placementIndex: number;
  paperWidthMm: number;
  paperHeightMm: number;
  isDuplex: boolean;
  updatePlacement: (index: number, patch: Partial<SmartPaperLayout['placements'][number]>) => void;
}

export function SmartPaperPlacementControls({
  placement,
  placementIndex,
  paperWidthMm,
  paperHeightMm,
  isDuplex,
  updatePlacement,
}: Props) {
  const moveBy = (dxMm: number, dyMm: number) =>
    updatePlacement(
      placementIndex,
      clampPlacementPosition(
        placement,
        paperWidthMm,
        paperHeightMm,
        placement.xMm + dxMm,
        placement.yMm + dyMm
      )
    );

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
      <button type="button" onClick={() => moveBy(-5, 0)} style={{ minHeight: 44, minWidth: 44 }}>
        Left
      </button>
      <button type="button" onClick={() => moveBy(5, 0)} style={{ minHeight: 44, minWidth: 44 }}>
        Right
      </button>
      <button type="button" onClick={() => moveBy(0, -5)} style={{ minHeight: 44, minWidth: 44 }}>
        Up
      </button>
      <button type="button" onClick={() => moveBy(0, 5)} style={{ minHeight: 44, minWidth: 44 }}>
        Down
      </button>
      {placement.frameMode !== 'standard_card' && (
        <>
          <button
            type="button"
            onClick={() =>
              updatePlacement(
                placementIndex,
                resizeVisualPlacement(placement, paperWidthMm, paperHeightMm, 0.9)
              )
            }
            style={{ minHeight: 44, padding: '0 10px' }}
          >
            Smaller
          </button>
          <button
            type="button"
            onClick={() =>
              updatePlacement(
                placementIndex,
                resizeVisualPlacement(placement, paperWidthMm, paperHeightMm, 1.1)
              )
            }
            style={{ minHeight: 44, padding: '0 10px' }}
          >
            Larger
          </button>
        </>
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
        style={{ minHeight: 44, padding: '0 10px' }}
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
          style={{ minHeight: 44, padding: '0 10px' }}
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
