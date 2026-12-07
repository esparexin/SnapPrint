'use client';

import React, { useRef, useState } from 'react';
import { SmartPaperCrop, STANDARD_CARD_DIMENSIONS_MM } from '@snapprint/contracts';
import { computeStandardCardCrop, deriveStandardCardTransform } from '@snapprint/domain';
import { CARD_NUDGE_CONTROLS, getCropPreviewBoxStyle } from './smart-paper-ui-helpers';

interface Props {
  filename: string;
  previewUrl: string;
  isPdf: boolean;
  sourceWidth: number;
  sourceHeight: number;
  crop?: SmartPaperCrop;
  onChangeCrop: (crop: SmartPaperCrop | undefined) => void;
  onDone: () => void;
}

const FRAME_RATIO = STANDARD_CARD_DIMENSIONS_MM.widthMm / STANDARD_CARD_DIMENSIONS_MM.heightMm;

export function SmartPaperCardFramer({
  filename,
  previewUrl,
  isPdf,
  sourceWidth,
  sourceHeight,
  crop,
  onChangeCrop,
  onDone,
}: Props) {
  const initial = deriveStandardCardTransform(sourceWidth, sourceHeight, crop);
  const [zoom, setZoom] = useState(initial.zoom);
  const [panX, setPanX] = useState(initial.panX);
  const [panY, setPanY] = useState(initial.panY);
  const dragRef = useRef<{ x: number; y: number; startPanX: number; startPanY: number } | null>(
    null
  );

  const activeCrop = crop ?? computeStandardCardCrop(sourceWidth, sourceHeight, panX, panY, zoom);
  function commit(nextPanX: number, nextPanY: number, nextZoom: number) {
    const z = Math.max(1, Math.min(4, nextZoom));
    const px = Math.max(-1, Math.min(1, nextPanX));
    const py = Math.max(-1, Math.min(1, nextPanY));
    setZoom(z);
    setPanX(px);
    setPanY(py);
    onChangeCrop(computeStandardCardCrop(sourceWidth, sourceHeight, px, py, z));
  }

  function resetFraming() {
    setZoom(1);
    setPanX(0);
    setPanY(0);
    onChangeCrop(computeStandardCardCrop(sourceWidth, sourceHeight, 0, 0, 1));
  }

  return (
    <div style={{ border: '1px solid #cbd5e1', borderRadius: 8, padding: 12, marginBottom: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
        <strong style={{ fontSize: 13 }}>Standard Card Frame — {filename}</strong>
        <button type="button" onClick={onDone} style={{ minHeight: 44, padding: '0 12px' }}>
          Done Framing
        </button>
      </div>
      <div
        role="region"
        aria-label={`Card frame preview for ${filename}`}
        onPointerDown={(e) => {
          dragRef.current = { x: e.clientX, y: e.clientY, startPanX: panX, startPanY: panY };
        }}
        onPointerMove={(e) => {
          if (!dragRef.current) return;
          commit(
            dragRef.current.startPanX + (dragRef.current.x - e.clientX) / 100,
            dragRef.current.startPanY + (dragRef.current.y - e.clientY) / 100,
            zoom
          );
        }}
        onPointerUp={() => {
          dragRef.current = null;
        }}
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: 340,
          margin: '0 auto',
          aspectRatio: `${FRAME_RATIO}`,
          border: '2px solid #0284c7',
          borderRadius: 6,
          overflow: 'hidden',
          background: '#f8fafc',
          touchAction: 'none',
          cursor: 'grab',
        }}
      >
        {isPdf ? (
          <iframe
            src={`${previewUrl}#page=1&toolbar=0&navpanes=0&scrollbar=0`}
            title={filename}
            style={{ ...getCropPreviewBoxStyle(activeCrop), border: 'none', pointerEvents: 'none' }}
          />
        ) : (
          <img
            src={previewUrl}
            alt={filename}
            draggable={false}
            style={{ ...getCropPreviewBoxStyle(activeCrop), maxWidth: 'none', userSelect: 'none' }}
          />
        )}
      </div>
      <div
        style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 10, alignItems: 'center' }}
      >
        <label htmlFor="card-zoom-range" style={{ fontSize: 13, flex: '1 1 160px' }}>
          Zoom
          <input
            id="card-zoom-range"
            type="range"
            min="1"
            max="4"
            step="0.1"
            value={zoom}
            onChange={(e) => commit(panX, panY, Number(e.target.value))}
            style={{ width: '100%', minHeight: 44 }}
          />
        </label>
        {CARD_NUDGE_CONTROLS.map((ctrl) => (
          <button
            key={ctrl.label}
            type="button"
            onClick={() => commit(panX + ctrl.dx, panY + ctrl.dy, zoom)}
            style={{ minHeight: 44, minWidth: 44 }}
          >
            {ctrl.label}
          </button>
        ))}
        <button type="button" onClick={resetFraming} style={{ minHeight: 44, padding: '0 12px' }}>
          Reset Framing
        </button>
      </div>
    </div>
  );
}
