'use client';

import React, { useMemo, useRef, useState } from 'react';
import { SmartPaperCrop } from '@snapprint/contracts';
import { CropHandle, resizeCropByCornerHandle } from './smart-paper-gesture-helpers';
import { DEFAULT_VISUAL_CROP, VISUAL_CROP_HANDLES } from './smart-paper-layout-mutations';
import { safeCapturePointer } from './smart-paper-ui-helpers';
import { usePdfPagePreviews } from './use-pdf-page-previews';

interface Props {
  filename: string;
  previewUrl: string;
  isPdf: boolean;
  pageNumber: number;
  fallbackAspectRatio: number;
  initialCrop?: SmartPaperCrop;
  onApply: (crop: SmartPaperCrop | undefined) => void;
  onCancel: () => void;
}

export function SmartPaperCropOverlay(props: Props) {
  const {
    filename,
    previewUrl,
    isPdf,
    pageNumber,
    fallbackAspectRatio,
    initialCrop,
    onApply,
    onCancel,
  } = props;
  const [crop, setCrop] = useState<SmartPaperCrop>(initialCrop ?? DEFAULT_VISUAL_CROP);
  const boxRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    handle: CropHandle;
    x: number;
    y: number;
    start: SmartPaperCrop;
    pointerId: number;
  } | null>(null);
  const rendered = usePdfPagePreviews(
    useMemo(
      () => (isPdf ? [{ key: 'crop', url: previewUrl, pageNumber, maxEdgePx: 1000 }] : []),
      [isPdf, previewUrl, pageNumber]
    )
  ).pages.crop;
  const imageUrl = isPdf ? rendered?.objectUrl : previewUrl;
  const aspect =
    rendered?.widthPx && rendered?.heightPx
      ? rendered.widthPx / rendered.heightPx
      : fallbackAspectRatio;
  const isDefault =
    crop.xRatio < 0.01 && crop.yRatio < 0.01 && crop.widthRatio > 0.99 && crop.heightRatio > 0.99;

  return (
    <div className="sf-adjust-panel">
      <div className="sf-adjust-panel-hdr">
        <strong style={{ fontSize: 13 }}>Crop — {filename}</strong>
        <button type="button" onClick={onCancel} className="sf-adjust-btn">
          Cancel
        </button>
      </div>
      <div className="sf-crop-stage-wrap">
        <div ref={boxRef} className="sf-crop-stage" style={{ aspectRatio: `${aspect}` }}>
          {imageUrl && (
            <img src={imageUrl} alt={filename} draggable={false} className="sf-crop-img" />
          )}
          <div
            aria-label="Crop selection area"
            style={{
              position: 'absolute',
              left: `${crop.xRatio * 100}%`,
              top: `${crop.yRatio * 100}%`,
              width: `${crop.widthRatio * 100}%`,
              height: `${crop.heightRatio * 100}%`,
              border: '2px solid #38bdf8',
              boxShadow: 'inset 0 0 0 1px rgba(15, 23, 42, 0.25)',
            }}
          >
            {VISUAL_CROP_HANDLES.map((h) => (
              <button
                key={h.id}
                type="button"
                aria-label={h.label}
                className="sf-crop-handle"
                style={{ left: h.left, top: h.top, cursor: h.cursor }}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  safeCapturePointer(e.currentTarget, e.pointerId, true);
                  dragRef.current = {
                    handle: h.id,
                    x: e.clientX,
                    y: e.clientY,
                    start: crop,
                    pointerId: e.pointerId,
                  };
                }}
                onPointerMove={(e) => {
                  if (dragRef.current?.pointerId !== e.pointerId || !boxRef.current) return;
                  const rect = boxRef.current.getBoundingClientRect();
                  setCrop(
                    resizeCropByCornerHandle(
                      dragRef.current.start,
                      dragRef.current.handle,
                      (e.clientX - dragRef.current.x) / Math.max(1, rect.width),
                      (e.clientY - dragRef.current.y) / Math.max(1, rect.height)
                    )
                  );
                }}
                onPointerUp={(e) => {
                  if (dragRef.current?.pointerId === e.pointerId) {
                    safeCapturePointer(e.currentTarget, e.pointerId, false);
                    dragRef.current = null;
                  }
                }}
                onPointerCancel={() => {
                  dragRef.current = null;
                }}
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
          onClick={() => onApply(isDefault ? undefined : crop)}
          className="sf-adjust-btn--primary"
        >
          Apply Crop
        </button>
      </div>
    </div>
  );
}
