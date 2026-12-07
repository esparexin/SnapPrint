'use client';

import React, { useMemo, useRef, useState } from 'react';
import { SmartPaperCrop } from '@snapprint/contracts';
import { CropHandle, resizeCropByCornerHandle } from './smart-paper-gesture-helpers';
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

const DEFAULT_CROP: SmartPaperCrop = { xRatio: 0, yRatio: 0, widthRatio: 1, heightRatio: 1 };
const CROP_HANDLES: ReadonlyArray<{
  id: CropHandle;
  label: string;
  left: string;
  top: string;
  cursor: string;
}> = [
  { id: 'nw', label: 'Top-left crop handle', left: '0%', top: '0%', cursor: 'nwse-resize' },
  { id: 'ne', label: 'Top-right crop handle', left: '100%', top: '0%', cursor: 'nesw-resize' },
  { id: 'sw', label: 'Bottom-left crop handle', left: '0%', top: '100%', cursor: 'nesw-resize' },
  { id: 'se', label: 'Bottom-right crop handle', left: '100%', top: '100%', cursor: 'nwse-resize' },
];

export function SmartPaperCropOverlay({
  filename,
  previewUrl,
  isPdf,
  pageNumber,
  fallbackAspectRatio,
  initialCrop,
  onApply,
  onCancel,
}: Props) {
  const [crop, setCrop] = useState<SmartPaperCrop>(initialCrop ?? DEFAULT_CROP);
  const boxRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    handle: CropHandle;
    x: number;
    y: number;
    start: SmartPaperCrop;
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

  function handleMove(e: React.PointerEvent) {
    if (!dragRef.current || !boxRef.current) return;
    const rect = boxRef.current.getBoundingClientRect();
    setCrop(
      resizeCropByCornerHandle(
        dragRef.current.start,
        dragRef.current.handle,
        (e.clientX - dragRef.current.x) / Math.max(1, rect.width),
        (e.clientY - dragRef.current.y) / Math.max(1, rect.height)
      )
    );
  }

  return (
    <div className="sf-adjust-panel">
      <div className="sf-adjust-panel-hdr">
        <strong style={{ fontSize: 13 }}>Crop — {filename}</strong>
        <button type="button" onClick={onCancel} className="sf-adjust-btn">
          Cancel
        </button>
      </div>
      <div
        ref={boxRef}
        onPointerMove={handleMove}
        onPointerUp={() => {
          dragRef.current = null;
        }}
        onPointerCancel={() => {
          dragRef.current = null;
        }}
        className="sf-crop-stage"
        style={{ aspectRatio: `${aspect}` }}
      >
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
            boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.35)',
          }}
        >
          {CROP_HANDLES.map((h) => (
            <button
              key={h.id}
              type="button"
              aria-label={h.label}
              className="sf-crop-handle"
              onPointerDown={(e) => {
                e.stopPropagation();
                (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
                dragRef.current = { handle: h.id, x: e.clientX, y: e.clientY, start: crop };
              }}
              style={{ left: h.left, top: h.top, cursor: h.cursor }}
            />
          ))}
        </div>
      </div>
      <div className="sf-adjust-row">
        <button type="button" onClick={() => setCrop(DEFAULT_CROP)} className="sf-adjust-btn">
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
