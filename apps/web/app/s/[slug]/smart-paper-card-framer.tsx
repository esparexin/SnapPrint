'use client';

import React, { useMemo } from 'react';
import { SmartPaperCrop, STANDARD_CARD_DIMENSIONS_MM } from '@snapprint/contracts';
import { computeCardFramerKeyDelta } from './smart-paper-gesture-helpers';
import { getCropPreviewBoxStyle } from './smart-paper-ui-helpers';
import { usePdfPagePreviews } from './use-pdf-page-previews';
import { useCardFramerGestures } from './use-subeditor-gestures';

interface Props {
  filename: string;
  previewUrl: string;
  isPdf: boolean;
  pageNumber?: number;
  sourceWidth: number;
  sourceHeight: number;
  crop?: SmartPaperCrop;
  isGrayscale?: boolean;
  onChangeCrop: (crop: SmartPaperCrop | undefined) => void;
  onDone: () => void;
}

const FRAME_RATIO = STANDARD_CARD_DIMENSIONS_MM.widthMm / STANDARD_CARD_DIMENSIONS_MM.heightMm;

export function SmartPaperCardFramer({
  filename,
  previewUrl,
  isPdf,
  pageNumber = 1,
  sourceWidth,
  sourceHeight,
  crop,
  isGrayscale,
  onChangeCrop,
  onDone,
}: Props) {
  const pdfReq = useMemo(
    () => (isPdf ? [{ key: 'card', url: previewUrl, pageNumber, maxEdgePx: 1000 }] : []),
    [isPdf, previewUrl, pageNumber]
  );
  const pdf = usePdfPagePreviews(pdfReq);
  const rendered = pdf.pages.card;
  const effW = rendered?.widthPx ?? sourceWidth;
  const effH = rendered?.heightPx ?? sourceHeight;
  const displayUrl = isPdf ? rendered?.objectUrl : previewUrl;
  const { tf, frameBoxRef, activeCrop, commitAuthoritative, onPointer } = useCardFramerGestures(
    effW,
    effH,
    crop,
    onChangeCrop
  );

  return (
    <div className="sf-adjust-panel">
      <div className="sf-adjust-panel-hdr">
        <strong style={{ fontSize: 13 }}>Standard Card Frame — {filename}</strong>
        <button type="button" onClick={onDone} className="sf-adjust-btn">
          Done Framing
        </button>
      </div>
      <div
        ref={frameBoxRef}
        role="region"
        tabIndex={0}
        className="sf-card-frame-box"
        style={{ aspectRatio: `${FRAME_RATIO}` }}
        aria-label={`Card frame preview for ${filename}. Drag, pinch, or use arrow keys and plus or minus.`}
        onKeyDown={(e) => {
          const next = computeCardFramerKeyDelta(e.key, tf.panX, tf.panY, tf.zoom);
          if (next) {
            e.preventDefault();
            commitAuthoritative(next.panX, next.panY, next.zoom);
          }
        }}
        onPointerDown={(e) => onPointer('down', e)}
        onPointerMove={(e) => onPointer('move', e)}
        onPointerUp={(e) => onPointer('up', e)}
        onPointerCancel={(e) => onPointer('up', e)}
      >
        {isPdf && pdf.loading && !displayUrl && (
          <span className="sf-card-loading">Rendering page {pageNumber}...</span>
        )}
        {displayUrl && (
          <img
            src={displayUrl}
            alt={filename}
            draggable={false}
            style={{
              ...getCropPreviewBoxStyle(activeCrop),
              maxWidth: 'none',
              userSelect: 'none',
              filter: isGrayscale ? 'grayscale(100%)' : 'none',
            }}
          />
        )}
        {isPdf && pdf.errors.card && !displayUrl && (
          <iframe
            src={`${previewUrl}#page=${pageNumber}&toolbar=0&navpanes=0&scrollbar=0`}
            title={filename}
            style={{ ...getCropPreviewBoxStyle(activeCrop), border: 'none', pointerEvents: 'none' }}
          />
        )}
      </div>
      <div className="sf-adjust-row">
        <button
          type="button"
          onClick={() => commitAuthoritative(0, 0, 1)}
          className="sf-adjust-btn"
          style={{ marginLeft: 'auto' }}
        >
          Reset Framing
        </button>
      </div>
    </div>
  );
}
