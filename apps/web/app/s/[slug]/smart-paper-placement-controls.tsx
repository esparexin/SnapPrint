'use client';

import React from 'react';
import { SmartPaperLayout } from '@snapprint/contracts';
import { computePlacementKeyPatch } from './smart-paper-gesture-helpers';
import { TrashIcon } from './storefront-icons';

interface Props {
  selection?: { p: SmartPaperLayout['placements'][number]; index: number };
  isDuplex: boolean;
  canRemove: boolean;
  onRotatePointerDown: (event: React.PointerEvent) => void;
  paper: { widthMm: number; heightMm: number };
  onUpdate: (index: number, patch: Partial<SmartPaperLayout['placements'][number]>) => void;
  onRemove: (index: number) => void;
  children?: React.ReactNode;
}

export function SmartPaperPlacementControls({
  selection,
  isDuplex,
  canRemove,
  onRotatePointerDown,
  paper,
  onUpdate,
  onRemove,
  children,
}: Props) {
  return (
    <div className="sf-placement-controls" role="group" aria-label="Image controls">
      {selection && (
        <>
          <button
            type="button"
            aria-label="Rotate image"
            title="Rotate image"
            className="sf-adjust-btn sf-edit-icon-btn sf-rotate-handle"
            onPointerDown={onRotatePointerDown}
            onClick={(event) => {
              if (event.detail !== 0) return;
              const patch = computePlacementKeyPatch(
                'r',
                false,
                selection.p,
                paper.widthMm,
                paper.heightMm
              );
              if (patch) onUpdate(selection.index, patch);
            }}
          >
            <span aria-hidden="true">↻</span>
          </button>
          <button
            type="button"
            aria-label="Remove image from sheet"
            title="Remove image"
            className="sf-adjust-btn sf-adjust-btn--danger sf-edit-icon-btn"
            disabled={!canRemove}
            onClick={() => onRemove(selection.index)}
          >
            <TrashIcon size={18} />
          </button>
          {isDuplex && (
            <button
              type="button"
              onClick={() =>
                onUpdate(selection.index, {
                  side: selection.p.side === 'front' ? 'back' : 'front',
                })
              }
              className="sf-adjust-btn"
            >
              {selection.p.side === 'front' ? 'Front' : 'Back'}
            </button>
          )}
        </>
      )}
      {children}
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
    <div className="sf-sheet-tabs" role="tablist" aria-label="Printable sheets">
      {faces.map((f, i) => (
        <button
          key={`${f.groupId}-${f.sheetNumber}-${f.side}`}
          type="button"
          role="tab"
          aria-selected={i === faceIdx}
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
