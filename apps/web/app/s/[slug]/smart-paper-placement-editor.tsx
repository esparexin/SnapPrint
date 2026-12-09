'use client';

import React, { useMemo, useState } from 'react';
import { CustomPaperSizeSummary, SmartPaperLayout } from '@snapprint/contracts';
import { resolveSmartPaperOutputGroups } from '@snapprint/domain';
import { UploadedDocInfo } from './document-print-workflow-helpers';
import { SmartPaperPlacementControls, SmartPaperSheetTabs } from './smart-paper-placement-controls';
import { SmartPaperPlacementTile } from './smart-paper-placement-tile';
import { listLayoutSheetFaces } from './smart-paper-sheet-labels';
import { getPaperCanvasStyle, resolveVisiblePlacements } from './smart-paper-ui-helpers';
import { buildVisiblePdfRequests, usePdfPagePreviews } from './use-pdf-page-previews';
import { usePlacementGestures } from './use-placement-gestures';

interface Props {
  layout: SmartPaperLayout;
  docs: UploadedDocInfo[];
  customPaperSizes?: readonly CustomPaperSizeSummary[];
  faceIdx: number;
  onSelectFace: (idx: number) => void;
  updatePlacement: (index: number, patch: Partial<SmartPaperLayout['placements'][number]>) => void;
  onStartCrop?: (placementIndex: number) => void;
  onToggleCard?: (assetId: string) => void;
  onFrameCard?: (assetId: string) => void;
}

export function SmartPaperPlacementEditor({
  layout,
  docs,
  customPaperSizes,
  faceIdx,
  onSelectFace,
  updatePlacement,
  onStartCrop,
  onToggleCard,
  onFrameCard,
}: Props) {
  const groups = useMemo(() => resolveSmartPaperOutputGroups(layout), [layout]);
  const faces = useMemo(
    () => listLayoutSheetFaces(groups, docs, customPaperSizes),
    [groups, docs, customPaperSizes]
  );
  const [selectedIdx, setSelectedIdx] = useState(0);
  const { activeFace, activeGroup, visible } = useMemo(
    () => resolveVisiblePlacements(groups, faces, faceIdx, layout.placements),
    [groups, faces, faceIdx, layout.placements]
  );
  const pdfPreviews = usePdfPagePreviews(
    useMemo(() => buildVisiblePdfRequests(visible, docs), [visible, docs])
  );
  const gestures = usePlacementGestures(
    layout,
    activeGroup?.paperWidthMm ?? layout.paperWidthMm,
    activeGroup?.paperHeightMm ?? layout.paperHeightMm,
    updatePlacement,
    setSelectedIdx
  );
  if (!activeFace || !activeGroup) return null;
  const activeEntry = visible.find((v) => v.index === selectedIdx) ?? visible[0];
  const activeFilename =
    (activeEntry && docs.find((d) => d.assetId === activeEntry.p.assetId)?.filename) ?? 'Document';

  return (
    <div>
      <SmartPaperSheetTabs faces={faces} faceIdx={faceIdx} onSelectFace={onSelectFace} />
      <div className="sf-paper-stage">
        <div
          ref={gestures.canvasRef}
          className="sf-paper-canvas"
          aria-label={`Page ${activeFace.displayPageNumber ?? activeFace.sheetNumber} preview`}
          onPointerMove={gestures.handleMove}
          onPointerUp={gestures.handleUp}
          onPointerCancel={gestures.handleUp}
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
                onTilePointerDown={(e) => gestures.onTileDown(e, index, p)}
                onResizePointerDown={(e) => gestures.onResizeDown(e, index, p)}
              />
            );
          })}
        </div>
      </div>
      {activeEntry && (
        <SmartPaperPlacementControls
          filename={activeFilename}
          placement={activeEntry.p}
          placementIndex={activeEntry.index}
          paperWidthMm={activeGroup.paperWidthMm}
          paperHeightMm={activeGroup.paperHeightMm}
          isDuplex={activeGroup.sides === 'double_sided'}
          onStartCrop={onStartCrop ? () => onStartCrop(activeEntry.index) : undefined}
          onToggleCard={onToggleCard}
          onFrameCard={onFrameCard}
          updatePlacement={updatePlacement}
        />
      )}
    </div>
  );
}
