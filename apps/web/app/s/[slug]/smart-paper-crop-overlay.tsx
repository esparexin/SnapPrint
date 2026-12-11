'use client';

import React, { useState } from 'react';
import { SmartPaperCrop } from '@snapprint/contracts';
import {
  ARROW_DELTAS,
  getCropSelectionStyle,
  isFullCropBox,
  resizeCropByCornerHandle,
} from './smart-paper-gesture-helpers';
import { DEFAULT_VISUAL_CROP, VISUAL_CROP_HANDLES } from './smart-paper-layout-mutations';
import { useSmartCrop } from './use-smart-crop';
import { useCropOverlayGestures } from './use-subeditor-gestures';

interface Props {
  filename: string;
  previewUrl: string;
  fallbackAspectRatio: number;
  initialCrop?: SmartPaperCrop;
  isGrayscale?: boolean;
  onApply: (crop: SmartPaperCrop | undefined, resolvedAspect?: number) => void;
  onCancel: () => void;
}

export function SmartPaperCropOverlay({
  filename,
  previewUrl,
  fallbackAspectRatio,
  initialCrop,
  isGrayscale,
  onApply,
  onCancel,
}: Props) {
  const { crop, setCrop, boxRef, startHandleDrag, moveHandleDrag, endDrag } =
    useCropOverlayGestures(initialCrop);
  const [imageSize, setImageSize] = useState<{ width: number; height: number } | null>(null);
  const smartCrop = useSmartCrop(setCrop);
  const resolvedSourceAspect = imageSize ? imageSize.width / imageSize.height : undefined;
  const aspect = Math.max(0.1, resolvedSourceAspect ?? fallbackAspectRatio);
  const stageStyle = {
    aspectRatio: `${aspect}`,
    width: `min(100%, calc(36dvh * ${aspect.toFixed(4)}))`,
    touchAction: 'none' as const,
  };

  return (
    <div className="sf-adjust-panel">
      <div className="sf-adjust-panel-hdr">
        <strong className="sf-crop-title">Crop — {filename}</strong>
        <button
          type="button"
          onClick={() => {
            smartCrop.cancel();
            onCancel();
          }}
          className="sf-adjust-btn"
        >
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
          <img
            src={previewUrl}
            alt={filename}
            draggable={false}
            className="sf-crop-img"
            style={{ filter: isGrayscale ? 'grayscale(100%)' : 'none' }}
            onLoad={(e) => {
              const { naturalWidth: width, naturalHeight: height } = e.currentTarget;
              if (width > 0 && height > 0) setImageSize({ width, height });
            }}
          />
          <div aria-label="Crop selection area" style={getCropSelectionStyle(crop)}>
            {VISUAL_CROP_HANDLES.map((h) => (
              <button
                key={h.id}
                type="button"
                aria-label={h.label}
                className="sf-crop-handle"
                style={{ left: h.left, top: h.top, cursor: h.cursor }}
                onPointerDown={(e) => {
                  smartCrop.cancel();
                  startHandleDrag(e, h.id);
                }}
                onKeyDown={(e) => {
                  const arrow = ARROW_DELTAS[e.key];
                  if (!arrow) return;
                  e.preventDefault();
                  smartCrop.cancel();
                  const step = e.shiftKey ? 0.05 : 0.01;
                  setCrop(resizeCropByCornerHandle(crop, h.id, arrow[0] * step, arrow[1] * step));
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
          onClick={() => imageSize && smartCrop.detect({ ...imageSize, previewUrl })}
          disabled={!imageSize || smartCrop.detecting}
          className="sf-adjust-btn sf-adjust-btn--outline"
        >
          Smart Crop
        </button>
        <button
          type="button"
          onClick={() => {
            smartCrop.cancel();
            setCrop(DEFAULT_VISUAL_CROP);
          }}
          className="sf-adjust-btn"
        >
          Reset Crop
        </button>
        <button
          type="button"
          onClick={() => {
            smartCrop.cancel();
            onApply(isFullCropBox(crop) ? undefined : crop, resolvedSourceAspect ?? undefined);
          }}
          className="sf-adjust-btn--primary"
        >
          Apply Crop
        </button>
      </div>
      <div className="sf-smart-crop-status" role="status">
        {smartCrop.message}
      </div>
    </div>
  );
}
