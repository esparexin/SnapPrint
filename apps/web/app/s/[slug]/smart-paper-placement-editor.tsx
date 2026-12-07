'use client';

import React, { useMemo, useRef, useState } from 'react';
import { SmartPaperLayout } from '@snapprint/contracts';
import { getEffectivePlacementDimensions, resolveSmartPaperOutputGroups } from '@snapprint/domain';
import { UploadedDocInfo } from './document-print-workflow-helpers';
import { listLayoutSheetFaces } from './smart-paper-layout-builder';
import { SmartPaperPlacementControls, SmartPaperSheetTabs } from './smart-paper-placement-controls';
import {
  computeDraggedPlacementMm,
  getCropPreviewBoxStyle,
  getPaperCanvasStyle,
  getPlacementCanvasBoxStyle,
} from './smart-paper-ui-helpers';

interface Props {
  layout: SmartPaperLayout;
  docs: UploadedDocInfo[];
  updatePlacement: (index: number, patch: Partial<SmartPaperLayout['placements'][number]>) => void;
}

export function SmartPaperPlacementEditor({ layout, docs, updatePlacement }: Props) {
  const groups = useMemo(() => resolveSmartPaperOutputGroups(layout), [layout]);
  const faces = useMemo(() => listLayoutSheetFaces(groups), [groups]);

  const [faceIdx, setFaceIdx] = useState(0);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const canvasRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    index: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const activeFace = faces[faceIdx] ?? faces[0];
  const activeGroup = groups.find((g) => g.groupId === activeFace?.groupId) ?? groups[0];
  if (!activeFace || !activeGroup) return null;

  const visible = layout.placements
    .map((p, index) => ({ p, index }))
    .filter(
      ({ p }) =>
        (p.groupId ?? 'default') === activeGroup.groupId &&
        p.sheetNumber === activeFace.sheetNumber &&
        p.side === activeFace.side
    );
  const activeEntry = visible.find((v) => v.index === selectedIdx) ?? visible[0];

  return (
    <div>
      <SmartPaperSheetTabs faces={faces} faceIdx={faceIdx} onSelectFace={setFaceIdx} />
      <div
        ref={canvasRef}
        aria-label={`Sheet ${activeFace.sheetNumber} ${activeFace.side} preview`}
        onPointerMove={(e) => {
          if (!dragRef.current || !canvasRef.current) return;
          const target = layout.placements[dragRef.current.index];
          if (!target) return;
          const rect = canvasRef.current.getBoundingClientRect();
          updatePlacement(
            dragRef.current.index,
            computeDraggedPlacementMm(
              target,
              activeGroup.paperWidthMm,
              activeGroup.paperHeightMm,
              dragRef.current,
              e.clientX,
              e.clientY,
              rect.width,
              rect.height
            )
          );
        }}
        onPointerUp={() => {
          dragRef.current = null;
        }}
        style={getPaperCanvasStyle(activeGroup.paperWidthMm, activeGroup.paperHeightMm)}
      >
        {visible.map(({ p, index }) => {
          const doc = docs.find((d) => d.assetId === p.assetId);
          const isPdf = (doc?.filename ?? '').toLowerCase().endsWith('.pdf');
          const { widthMm, heightMm } = getEffectivePlacementDimensions(p);
          return (
            <div
              key={`${p.assetId}-${p.pageNumber}-${p.sourceCopyNumber}-${index}`}
              role="button"
              tabIndex={0}
              aria-label={`Select ${doc?.filename ?? 'document'} page ${p.pageNumber}`}
              onClick={() => setSelectedIdx(index)}
              onPointerDown={(e) => {
                setSelectedIdx(index);
                dragRef.current = {
                  index,
                  startX: e.clientX,
                  startY: e.clientY,
                  origX: p.xMm,
                  origY: p.yMm,
                };
              }}
              style={getPlacementCanvasBoxStyle(
                p.xMm,
                p.yMm,
                widthMm,
                heightMm,
                activeGroup.paperWidthMm,
                activeGroup.paperHeightMm,
                activeEntry?.index === index
              )}
            >
              {doc?.previewUrl && !isPdf && (
                <img
                  src={doc.previewUrl}
                  alt={doc.filename}
                  draggable={false}
                  style={{
                    ...getCropPreviewBoxStyle(p.crop),
                    transform: `rotate(${p.rotationDegrees}deg)`,
                    objectFit: p.crop ? undefined : 'contain',
                  }}
                />
              )}
              {doc?.previewUrl && isPdf && (
                <span style={{ fontSize: 10, padding: 2, display: 'block', color: '#334155' }}>
                  {doc.filename} · p.{p.pageNumber}
                </span>
              )}
            </div>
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
          updatePlacement={updatePlacement}
        />
      )}
    </div>
  );
}
