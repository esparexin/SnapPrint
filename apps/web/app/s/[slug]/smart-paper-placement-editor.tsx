'use client';

import React, { useMemo, useRef } from 'react';
import { DocumentOrientationSelect } from './document-orientation-select';
import { SmartPaperLayout } from '@snapprint/contracts';
import { UploadedDocInfo } from './document-print-workflow-helpers';
import { getEffectivePlacementDimensions } from '@snapprint/domain';
import { getInCanvasAddBox, RESIZE_HANDLE_MIN_SIZE_PX } from './smart-paper-gesture-helpers';
import * as sl from './smart-paper-sheet-labels';
import { SmartPaperAddButton, SmartPaperInCanvasAddBox } from './smart-paper-canvas-add';
import { SmartPaperPlacementControls, SmartPaperSheetTabs } from './smart-paper-placement-controls';
import { SmartPaperPlacementTile } from './smart-paper-placement-tile';
import { buildVisiblePdfRequests, usePdfPagePreviews } from './use-pdf-page-previews';
import { usePlacementGestures } from './use-placement-gestures';
import { useElementBoxSize } from './use-subeditor-gestures';

interface Props {
  layout: SmartPaperLayout;
  docs: UploadedDocInfo[];
  view: ReturnType<typeof sl.computeEditorFaceView>;
  faceIdx: number;
  selection?: Props['view']['visible'][number];
  orientation?: React.ComponentProps<typeof DocumentOrientationSelect>;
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
  onReportNaturalAspect?: (assetId: string, ratio: number) => void;
}

export function SmartPaperPlacementEditor(props: Props) {
  const { layout, docs, faceIdx, view, selection } = props;
  const isUploading = (props.uploadStatus?.uploadingCount ?? 0) > 0;
  const selectedTileRef = useRef<HTMLDivElement>(null);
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
  const overlapping = sl.findOverlappingIndices(visible, gestures.transient);
  const inCanvasStyle =
    (props.onAddToActiveSheet || isUploading) && !props.inCanvasAddDismissed
      ? getInCanvasAddBox(emptyRegion, paperW, paperH, canvasPx)
      : null;
  const uploadLabel = props.uploadStatus?.activeFilename
    ? `Uploading ${props.uploadStatus.activeFilename}...`
    : 'Uploading...';
  const selectedSize = selection && getEffectivePlacementDimensions(selection.p);
  const tileSpec = {
    compactResize:
      !selectedSize ||
      Math.min(
        (selectedSize.widthMm / paperW) * canvasPx.width,
        (selectedSize.heightMm / paperH) * canvasPx.height
      ) < RESIZE_HANDLE_MIN_SIZE_PX,
    paperWidthMm: paperW,
    paperHeightMm: paperH,
    isGrayscale: activeGroup.colorMode === 'black_and_white',
  };
  return (
    <div
      onPointerMove={gestures.handleMove}
      onPointerUp={gestures.handleUp}
      onPointerCancel={gestures.handleCancel}
    >
      <SmartPaperSheetTabs faces={faces} faceIdx={faceIdx} onSelectFace={props.onSelectFace} />
      {props.orientation && <DocumentOrientationSelect {...props.orientation} photoEditor />}
      <SmartPaperPlacementControls
        selection={selection}
        canRemove={layout.placements.length > 1}
        isDuplex={activeGroup.sides === 'double_sided'}
        onRotatePointerDown={(event) => {
          if (selection && selectedTileRef.current)
            gestures.onRotateDown(event, selection.index, selection.p, selectedTileRef.current);
        }}
        paper={{ widthMm: paperW, heightMm: paperH }}
        onUpdate={props.updatePlacement}
        onRemove={props.onRemovePlacement}
      >
        {!inCanvasStyle && props.onOpenAddPrompt && (
          <SmartPaperAddButton
            isUploading={isUploading}
            uploadingLabel={uploadLabel}
            onClick={props.onOpenAddPrompt}
          />
        )}
      </SmartPaperPlacementControls>
      <div className="sf-paper-stage">
        <div
          ref={gestures.canvasRef}
          className="sf-paper-canvas"
          aria-label={`Page ${activeFace.displayPageNumber ?? activeFace.sheetNumber} preview`}
          style={canvasStyle}
        >
          {visible.map(({ p, index }) => {
            const { filename, imgSrc } = sl.resolveTilePreview(p, docs, pdfPreviews.pages);
            const tr = gestures.transient?.index === index ? gestures.transient : undefined;
            return (
              <SmartPaperPlacementTile
                key={`${p.assetId}-${p.pageNumber}-${p.sourceCopyNumber}-${index}`}
                {...tileSpec}
                placement={tr ? { ...p, ...tr.patch } : p}
                filename={filename}
                imgSrc={imgSrc}
                isSelected={selection?.index === index}
                selectedTileRef={selectedTileRef}
                transientRotateDeltaDeg={tr?.visualRotateDeltaDeg}
                isOverlapping={overlapping.has(index)}
                onSelect={() => props.onSelectIdx(index)}
                onUpdate={(patch) => props.updatePlacement(index, patch)}
                onTilePointerDown={(e) => gestures.onTileDown(e, index, p)}
                onResizePointerDown={(e, c) => gestures.onResizeDown(e, index, p, c)}
                onImgAspect={(r) => props.onReportNaturalAspect?.(p.assetId, r)}
              />
            );
          })}
          {inCanvasStyle && (
            <SmartPaperInCanvasAddBox
              style={inCanvasStyle}
              isUploading={isUploading}
              uploadingLabel={uploadLabel}
              isGestureActive={Boolean(gestures.transient)}
              onAdd={() => !isUploading && props.onAddToActiveSheet?.(activeFace)}
              onDismiss={isUploading ? undefined : props.onDismissInCanvasAdd}
            />
          )}
        </div>
      </div>
    </div>
  );
}
