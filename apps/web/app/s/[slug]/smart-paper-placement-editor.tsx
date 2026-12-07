'use client';

import React, { useMemo, useRef, useState } from 'react';
import { SmartPaperLayout } from '@snapprint/contracts';
import { resolveSmartPaperOutputGroups } from '@snapprint/domain';
import { UploadedDocInfo } from './document-print-workflow-helpers';
import {
  createPlacementDragOrPinch,
  PlacementGestureMode,
  PointerPoint,
  resolvePlacementPointerPatch,
} from './smart-paper-gesture-helpers';
import { listLayoutSheetFaces } from './smart-paper-layout-builder';
import { SmartPaperPlacementControls, SmartPaperSheetTabs } from './smart-paper-placement-controls';
import { SmartPaperPlacementTile } from './smart-paper-placement-tile';
import { getPaperCanvasStyle, resolveVisiblePlacements } from './smart-paper-ui-helpers';
import { buildVisiblePdfRequests, usePdfPagePreviews } from './use-pdf-page-previews';

interface Props {
  layout: SmartPaperLayout;
  docs: UploadedDocInfo[];
  updatePlacement: (index: number, patch: Partial<SmartPaperLayout['placements'][number]>) => void;
  onStartCrop?: (placementIndex: number) => void;
}

export function SmartPaperPlacementEditor({ layout, docs, updatePlacement, onStartCrop }: Props) {
  const groups = useMemo(() => resolveSmartPaperOutputGroups(layout), [layout]);
  const faces = useMemo(() => listLayoutSheetFaces(groups), [groups]);
  const [faceIdx, setFaceIdx] = useState(0);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const canvasRef = useRef<HTMLDivElement>(null);
  const pointersRef = useRef<Map<number, PointerPoint>>(new Map());
  const modeRef = useRef<PlacementGestureMode | null>(null);

  const { activeFace, activeGroup, visible } = useMemo(
    () => resolveVisiblePlacements(groups, faces, faceIdx, layout.placements),
    [groups, faces, faceIdx, layout.placements]
  );
  const pdfPreviews = usePdfPagePreviews(
    useMemo(() => buildVisiblePdfRequests(visible, docs), [visible, docs])
  );
  if (!activeFace || !activeGroup) return null;
  const activeEntry = visible.find((v) => v.index === selectedIdx) ?? visible[0];

  function handleMove(e: React.PointerEvent) {
    if (pointersRef.current.has(e.pointerId))
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!modeRef.current || !canvasRef.current) return;
    const res = resolvePlacementPointerPatch(
      modeRef.current,
      pointersRef.current,
      layout.placements[modeRef.current.index],
      activeGroup.paperWidthMm,
      activeGroup.paperHeightMm,
      e.clientX,
      e.clientY,
      canvasRef.current.getBoundingClientRect()
    );
    if (res) updatePlacement(res.index, res.patch);
  }

  function handleUp(e: React.PointerEvent) {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2 && modeRef.current?.kind === 'pinch') modeRef.current = null;
    if (pointersRef.current.size === 0) modeRef.current = null;
  }

  return (
    <div>
      <SmartPaperSheetTabs faces={faces} faceIdx={faceIdx} onSelectFace={setFaceIdx} />
      <div
        ref={canvasRef}
        aria-label={`Sheet ${activeFace.sheetNumber} ${activeFace.side} preview`}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={handleUp}
        style={getPaperCanvasStyle(activeGroup.paperWidthMm, activeGroup.paperHeightMm)}
      >
        {visible.map(({ p, index }) => {
          const doc = docs.find((d) => d.assetId === p.assetId);
          const isPdf = (doc?.filename ?? '').toLowerCase().endsWith('.pdf');
          const imgSrc = isPdf
            ? pdfPreviews.pages[`${p.assetId}:${p.pageNumber}`]?.objectUrl
            : doc?.previewUrl;
          return (
            <SmartPaperPlacementTile
              key={`${p.assetId}-${p.pageNumber}-${p.sourceCopyNumber}-${index}`}
              placement={p}
              index={index}
              filename={doc?.filename ?? 'Document'}
              imgSrc={imgSrc}
              paperWidthMm={activeGroup.paperWidthMm}
              paperHeightMm={activeGroup.paperHeightMm}
              isSelected={activeEntry?.index === index}
              onSelect={() => setSelectedIdx(index)}
              onUpdate={(patch) => updatePlacement(index, patch)}
              onTilePointerDown={(e) => {
                setSelectedIdx(index);
                (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
                pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
                modeRef.current = createPlacementDragOrPinch(
                  pointersRef.current,
                  index,
                  e.clientX,
                  e.clientY,
                  p
                );
              }}
              onResizePointerDown={(e) => {
                e.stopPropagation();
                const box = e.currentTarget.parentElement?.getBoundingClientRect();
                modeRef.current = {
                  kind: 'resize',
                  index,
                  startX: e.clientX,
                  startY: e.clientY,
                  startW: p.widthMm,
                  boxW: box?.width ?? 100,
                };
              }}
            />
          );
        })}
      </div>
      {activeEntry && (
        <SmartPaperPlacementControls
          placement={activeEntry.p}
          placementIndex={activeEntry.index}
          paperWidthMm={activeGroup.paperWidthMm}
          paperHeightMm={activeGroup.paperHeightMm}
          isDuplex={activeGroup.sides === 'double_sided'}
          onStartCrop={onStartCrop ? () => onStartCrop(activeEntry.index) : undefined}
          updatePlacement={updatePlacement}
        />
      )}
    </div>
  );
}
