'use client';

import React, { useMemo, useState } from 'react';
import { SmartPaperCrop } from '@snapprint/contracts';
import { getCropSelectionStyle, isFullCropBox } from './smart-paper-gesture-helpers';
import { DEFAULT_VISUAL_CROP, VISUAL_CROP_HANDLES } from './smart-paper-layout-mutations';
import { usePdfPagePreviews } from './use-pdf-page-previews';
import { useCropOverlayGestures } from './use-subeditor-gestures';

interface Props {
  filename: string;
  previewUrl: string;
  isPdf: boolean;
  pageNumber: number;
  fallbackAspectRatio: number;
  initialCrop?: SmartPaperCrop;
  isGrayscale?: boolean;
  onApply: (crop: SmartPaperCrop | undefined, resolvedAspect?: number) => void;
  onCancel: () => void;
}

export function SmartPaperCropOverlay({
  filename,
  previewUrl,
  isPdf,
  pageNumber,
  fallbackAspectRatio,
  initialCrop,
  isGrayscale,
  onApply,
  onCancel,
}: Props) {
  const { crop, setCrop, boxRef, startHandleDrag, moveHandleDrag, endDrag } =
    useCropOverlayGestures(initialCrop);
  const [naturalAspect, setNaturalAspect] = useState<number | null>(null);
  const pdfReq = useMemo(
    () => (isPdf ? [{ key: 'crop', url: previewUrl, pageNumber, maxEdgePx: 1000 }] : []),
    [isPdf, previewUrl, pageNumber]
  );
  const rendered = usePdfPagePreviews(pdfReq).pages.crop;
  const imageUrl = isPdf ? rendered?.objectUrl : previewUrl;
  const resolvedSourceAspect =
    rendered?.widthPx && rendered?.heightPx ? rendered.widthPx / rendered.heightPx : naturalAspect;
  const aspect = Math.max(0.1, resolvedSourceAspect ?? fallbackAspectRatio);
  const stageStyle = {
    aspectRatio: `${aspect}`,
    width: `min(100%, calc(36dvh * ${aspect.toFixed(4)}))`,
    touchAction: 'none' as const,
  };

  return (
    <div className="sf-adjust-panel">
      <div className="sf-adjust-panel-hdr">
        <strong style={{ fontSize: 13 }}>Crop — {filename}</strong>
        <button type="button" onClick={onCancel} className="sf-adjust-btn">
          Cancel
        </button>
      </div>
      <div className="sf-crop-stage-wrap">
        <div
          ref={boxRef}
          className="sf-crop-stage"
          style={stageStyle}
          onPointerMove={moveHandleDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          {imageUrl && (
            <img
              src={imageUrl}
              alt={filename}
              draggable={false}
              className="sf-crop-img"
              style={{ filter: isGrayscale ? 'grayscale(100%)' : 'none' }}
              onLoad={(e) => {
                const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
                if (!isPdf && w > 0 && h > 0) setNaturalAspect(w / h);
              }}
            />
          )}
          <div aria-label="Crop selection area" style={getCropSelectionStyle(crop)}>
            {VISUAL_CROP_HANDLES.map((h) => (
              <button
                key={h.id}
                type="button"
                aria-label={h.label}
                className="sf-crop-handle"
                style={{ left: h.left, top: h.top, cursor: h.cursor }}
                onPointerDown={(e) => startHandleDrag(e, h.id)}
              >
                <span aria-hidden="true" className="sf-crop-handle-dot" />
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="sf-adjust-row">
        <button
          type="button"
          onClick={() => setCrop(DEFAULT_VISUAL_CROP)}
          className="sf-adjust-btn"
        >
          Reset Crop
        </button>
        <button
          type="button"
          onClick={() =>
            onApply(isFullCropBox(crop) ? undefined : crop, resolvedSourceAspect ?? undefined)
          }
          className="sf-adjust-btn--primary"
        >
          Apply Crop
        </button>
      </div>
    </div>
  );
}
