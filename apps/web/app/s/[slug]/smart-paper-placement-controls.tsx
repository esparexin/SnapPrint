'use client';

import React from 'react';
import { SmartPaperLayout } from '@snapprint/contracts';

interface Props {
  placement: SmartPaperLayout['placements'][number];
  placementIndex: number;
  isDuplex: boolean;
  onStartCrop?: () => void;
  onToggleCard?: (assetId: string) => void;
  onFrameCard?: (assetId: string) => void;
  updatePlacement: (index: number, patch: Partial<SmartPaperLayout['placements'][number]>) => void;
}

export function SmartPaperPlacementControls({
  placement,
  placementIndex,
  isDuplex,
  onStartCrop,
  onToggleCard,
  onFrameCard,
  updatePlacement,
}: Props) {
  const isCard = placement.frameMode === 'standard_card';
  return (
    <div className="sf-placement-controls">
      <div className="sf-placement-btn-row">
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
            {placement.side === 'front' ? 'Front' : 'Back'}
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

export function SmartPaperInCanvasAddBox(p: {
  style: React.CSSProperties;
  onAdd: () => void;
  onDismiss?: () => void;
}) {
  return (
    <div className="sf-canvas-add-wrap" style={p.style}>
      <button type="button" className="sf-canvas-add-btn" onClick={p.onAdd}>
        Add Photo / Document
      </button>
      {p.onDismiss && (
        <button
          type="button"
          aria-label="Hide in-page Add Photo / Document placeholder"
          title="Hide placeholder"
          className="sf-canvas-add-dismiss"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => (e.stopPropagation(), p.onDismiss?.())}
        >
          <span aria-hidden="true" className="sf-canvas-add-dismiss-dot">
            ×
          </span>
        </button>
      )}
    </div>
  );
}

export function SmartPaperBelowAddButton({ onClick }: { onClick: () => void }) {
  return (
    <div className="sf-below-add-wrap">
      <button
        type="button"
        onClick={onClick}
        className="sf-adjust-btn sf-adjust-btn--outline sf-below-add-btn"
      >
        Add Photo / Document
      </button>
    </div>
  );
}
