'use client';

import React from 'react';
import { SmartPaperLayout } from '@snapprint/contracts';

interface Props {
  layout: SmartPaperLayout;
  updatePlacement: (index: number, patch: Partial<SmartPaperLayout['placements'][number]>) => void;
}

export function SmartPaperPlacementEditor({ layout, updatePlacement }: Props) {
  const firstSheet = layout.placements.filter(
    (placement) => placement.sheetNumber === 1 && placement.side === 'front'
  );
  return (
    <>
      <div
        aria-label="Layout preview, first sheet front"
        style={{
          position: 'relative',
          width: '100%',
          maxHeight: '42vh',
          aspectRatio: `${layout.paperWidthMm} / ${layout.paperHeightMm}`,
          border: '1px solid #94a3b8',
          background: '#f8fafc',
          overflow: 'hidden',
        }}
      >
        {firstSheet.map((placement, index) => {
          const widthMm = placement.rotationDegrees === 90 ? placement.heightMm : placement.widthMm;
          const heightMm =
            placement.rotationDegrees === 90 ? placement.widthMm : placement.heightMm;
          return (
            <div
              key={`${placement.assetId}-${placement.pageNumber}-${index}`}
              style={{
                position: 'absolute',
                left: `${(placement.xMm / layout.paperWidthMm) * 100}%`,
                top: `${(placement.yMm / layout.paperHeightMm) * 100}%`,
                width: `${(widthMm / layout.paperWidthMm) * 100}%`,
                height: `${(heightMm / layout.paperHeightMm) * 100}%`,
                border: '1px solid #0284c7',
                background: '#e0f2fe',
                fontSize: 11,
                overflow: 'hidden',
              }}
            >
              Page {placement.pageNumber} · copy {placement.sourceCopyNumber}
            </div>
          );
        })}
      </div>
      <div style={{ maxHeight: 220, overflowY: 'auto', marginTop: 12 }}>
        {layout.placements.map((placement, index) => (
          <div
            key={`${placement.assetId}-${placement.pageNumber}-${placement.sheetNumber}-${index}`}
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(100px, 1fr))',
              gap: 8,
              marginBottom: 8,
            }}
          >
            <label htmlFor={`smart-paper-x-${index}`}>
              Page {placement.pageNumber}, copy {placement.sourceCopyNumber} X (mm)
              <input
                id={`smart-paper-x-${index}`}
                type="number"
                inputMode="decimal"
                min="0"
                step="0.1"
                value={placement.xMm}
                onChange={(event) => updatePlacement(index, { xMm: Number(event.target.value) })}
                style={{ width: '100%', minHeight: 44, fontSize: 16 }}
              />
            </label>
            <label htmlFor={`smart-paper-y-${index}`}>
              Y (mm)
              <input
                id={`smart-paper-y-${index}`}
                type="number"
                inputMode="decimal"
                min="0"
                step="0.1"
                value={placement.yMm}
                onChange={(event) => updatePlacement(index, { yMm: Number(event.target.value) })}
                style={{ width: '100%', minHeight: 44, fontSize: 16 }}
              />
            </label>
            <label htmlFor={`smart-paper-rotation-${index}`}>
              Rotation
              <select
                id={`smart-paper-rotation-${index}`}
                value={placement.rotationDegrees}
                onChange={(event) =>
                  updatePlacement(index, {
                    rotationDegrees: event.target.value === '90' ? 90 : 0,
                  })
                }
                style={{ width: '100%', minHeight: 44, fontSize: 16 }}
              >
                <option value={0}>0°</option>
                <option value={90}>90°</option>
              </select>
            </label>
            {layout.sides === 'double_sided' && (
              <label htmlFor={`smart-paper-side-${index}`}>
                Side
                <select
                  id={`smart-paper-side-${index}`}
                  value={placement.side}
                  onChange={(event) =>
                    updatePlacement(index, {
                      side: event.target.value === 'back' ? 'back' : 'front',
                    })
                  }
                  style={{ width: '100%', minHeight: 44, fontSize: 16 }}
                >
                  <option value="front">Front</option>
                  <option value="back">Back</option>
                </select>
              </label>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
