'use client';

import React, { useMemo } from 'react';
import { CustomPaperSizeSummary, SmartPaperLayout } from '@snapprint/contracts';
import { UploadedDocInfo } from './document-print-workflow-helpers';
import { getInCanvasAddBox } from './smart-paper-gesture-helpers';
import * as sl from './smart-paper-sheet-labels';
import { SmartPaperBelowAddButton, SmartPaperInCanvasAddBox } from './smart-paper-canvas-add';
import { SmartPaperPlacementControls, SmartPaperSheetTabs } from './smart-paper-placement-controls';
import { SmartPaperPlacementTile } from './smart-paper-placement-tile';
import { buildVisiblePdfRequests, usePdfPagePreviews } from './use-pdf-page-previews';
import { usePlacementGestures } from './use-placement-gestures';
import { useElementBoxSize } from './use-subeditor-gestures';

interface Props {
  layout: SmartPaperLayout;
  docs: UploadedDocInfo[];
  customPaperSizes?: readonly CustomPaperSizeSummary[];
  faceIdx: number;
  selectedIdx: number;
  uploadStatus?: { uploadingCount: number; activeFilename?: string; error: string | null };
  onSelectIdx: (idx: number) => void;
  onSelectFace: (idx: number) => void;
  updatePlacement: (index: number, patch: Partial<SmartPaperLayout['placements'][number]>) => void;
  onRemovePlacement: (index: number) => void;
  onAddToActiveSheet?: (f: {
    groupId: string;
    sheetNumber: number;
    side: 'front' | 'back';
  }) => void;
  inCanvasAddDismissed?: boolean;
  onDismissInCanvasAdd?: () => void;
  onOpenAddPrompt?: () => void;
  onStartCrop?: (placementIndex: number) => void;
  onFrameCard?: (assetId: string) => void;
  onReportNaturalAspect?: (assetId: string, ratio: number) => void;
}

export function SmartPaperPlacementEditor(props: Props) {
  const { layout, docs, customPaperSizes, faceIdx, selectedIdx } = props;
  const isUploading = (props.uploadStatus?.uploadingCount ?? 0) > 0;
  const view = useMemo(
    () => sl.computeEditorFaceView(layout, docs, customPaperSizes, faceIdx),
    [layout, docs, customPaperSizes, faceIdx]
  );
  const pdfPreviews = usePdfPagePreviews(
    useMemo(() => buildVisiblePdfRequests(view.visible, docs), [view.visible, docs])
  );
  const { faces, activeFace, activeGroup, visible, paperW, paperH, emptyRegion, canvasStyle } =
    view;
  const gestures = usePlacementGestures(
    layout,
    paperW,
    paperH,
    props.updatePlacement,
    props.onSelectIdx
  );
  const canvasPx = useElementBoxSize(gestures.canvasRef, `${paperW}:${paperH}:${faceIdx}`);
  if (!activeFace || !activeGroup) return null;

  const activeEntry = visible.find((v) => v.index === selectedIdx) ?? visible[0];
  const transient = gestures.transient;
  const overlapping = sl.findOverlappingIndices(visible, transient);
  const inCanvasStyle =
    (props.onAddToActiveSheet || isUploading) && !props.inCanvasAddDismissed
      ? getInCanvasAddBox(emptyRegion, paperW, paperH, canvasPx)
      : null;
  const addTarget = {
    groupId: activeGroup.groupId,
    sheetNumber: activeFace.sheetNumber,
    side: activeFace.side,
  };
  const uploadLabel = props.uploadStatus?.activeFilename
    ? `Uploading ${props.uploadStatus.activeFilename}...`
    : 'Uploading...';
  const tileSpec = {
    paperWidthMm: paperW,
    paperHeightMm: paperH,
    canRemove: layout.placements.length > 1,
    isGrayscale: activeGroup.colorMode === 'black_and_white',
  };

  return (
    <div>
      <SmartPaperSheetTabs faces={faces} faceIdx={faceIdx} onSelectFace={props.onSelectFace} />
      <div className="sf-paper-stage">
        <div
          ref={gestures.canvasRef}
          className="sf-paper-canvas"
          aria-label={`Page ${activeFace.displayPageNumber ?? activeFace.sheetNumber} preview`}
          onPointerMove={gestures.handleMove}
          onPointerUp={gestures.handleUp}
          onPointerCancel={gestures.handleCancel}
          style={canvasStyle}
        >
          {visible.map(({ p, index }) => {
            const { filename, imgSrc } = sl.resolveTilePreview(p, docs, pdfPreviews.pages);
            const tr = transient?.index === index ? transient : undefined;
            return (
              <SmartPaperPlacementTile
                key={`${p.assetId}-${p.pageNumber}-${p.sourceCopyNumber}-${index}`}
                {...tileSpec}
                placement={tr ? { ...p, ...tr.patch } : p}
                index={index}
                filename={filename}
                imgSrc={imgSrc}
                isSelected={activeEntry?.index === index}
                transientRotateDeltaDeg={tr?.visualRotateDeltaDeg}
                isOverlapping={overlapping.has(index)}
                onSelect={() => props.onSelectIdx(index)}
                onUpdate={(patch) => props.updatePlacement(index, patch)}
                onRemove={() => props.onRemovePlacement(index)}
                onTilePointerDown={(e) => gestures.onTileDown(e, index, p)}
                onResizePointerDown={(e, c) => gestures.onResizeDown(e, index, p, c)}
                onRotatePointerDown={(e, el) => gestures.onRotateDown(e, index, p, el)}
                onImgAspect={(r) => props.onReportNaturalAspect?.(p.assetId, r)}
              />
            );
          })}
          {inCanvasStyle && (
            <SmartPaperInCanvasAddBox
              style={inCanvasStyle}
              isUploading={isUploading}
              uploadingLabel={uploadLabel}
              isGestureActive={Boolean(transient)}
              onAdd={() => !isUploading && props.onAddToActiveSheet?.(addTarget)}
              onDismiss={isUploading ? undefined : props.onDismissInCanvasAdd}
            />
          )}
        </div>
      </div>
      {activeEntry && (
        <SmartPaperPlacementControls
          placement={activeEntry.p}
          placementIndex={activeEntry.index}
          isDuplex={activeGroup.sides === 'double_sided'}
          onStartCrop={props.onStartCrop ? () => props.onStartCrop?.(activeEntry.index) : undefined}
          onFrameCard={props.onFrameCard}
          updatePlacement={props.updatePlacement}
        />
      )}
      {!inCanvasStyle && props.onOpenAddPrompt && (
        <SmartPaperBelowAddButton isUploading={isUploading} onClick={props.onOpenAddPrompt} />
      )}
    </div>
  );
}
