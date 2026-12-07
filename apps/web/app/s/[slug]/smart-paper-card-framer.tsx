'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SmartPaperCrop, STANDARD_CARD_DIMENSIONS_MM } from '@snapprint/contracts';
import { computeStandardCardCrop, deriveStandardCardTransform } from '@snapprint/domain';
import * as g from './smart-paper-gesture-helpers';
import { getCropPreviewBoxStyle } from './smart-paper-ui-helpers';
import { usePdfPagePreviews } from './use-pdf-page-previews';

interface Props {
  filename: string;
  previewUrl: string;
  isPdf: boolean;
  pageNumber?: number;
  sourceWidth: number;
  sourceHeight: number;
  crop?: SmartPaperCrop;
  onChangeCrop: (crop: SmartPaperCrop | undefined) => void;
  onDone: () => void;
}

const FRAME_RATIO = STANDARD_CARD_DIMENSIONS_MM.widthMm / STANDARD_CARD_DIMENSIONS_MM.heightMm;

export function SmartPaperCardFramer(props: Props) {
  const {
    filename,
    previewUrl,
    isPdf,
    pageNumber = 1,
    sourceWidth,
    sourceHeight,
    crop,
    onChangeCrop,
    onDone,
  } = props;
  const pdf = usePdfPagePreviews(
    useMemo(
      () => (isPdf ? [{ key: 'card', url: previewUrl, pageNumber, maxEdgePx: 1000 }] : []),
      [isPdf, previewUrl, pageNumber]
    )
  );
  const rendered = pdf.pages.card;
  const effW = rendered?.widthPx ?? sourceWidth;
  const effH = rendered?.heightPx ?? sourceHeight;
  const displayUrl = isPdf ? rendered?.objectUrl : previewUrl;

  const [tf, setTf] = useState(() => deriveStandardCardTransform(effW, effH, crop));
  const frameBoxRef = useRef<HTMLDivElement>(null);
  const pointersRef = useRef<Map<number, g.PointerPoint>>(new Map());
  const gestureRef = useRef<g.CardGestureState>({ drag: null, pinch: null });
  const activeCrop = crop ?? computeStandardCardCrop(effW, effH, tf.panX, tf.panY, tf.zoom);

  function commit(panX: number, panY: number, zoom: number) {
    const next = g.clampCardTransform(panX, panY, zoom);
    setTf(next);
    onChangeCrop(computeStandardCardCrop(effW, effH, next.panX, next.panY, next.zoom));
  }

  const stateRef = useRef({ tf, commit });
  stateRef.current = { tf, commit };

  useEffect(() => {
    const el = frameBoxRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const { tf: cur, commit: apply } = stateRef.current;
      apply(cur.panX, cur.panY, cur.zoom + (e.deltaY < 0 ? 0.15 : -0.15));
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  function onPointer(phase: 'down' | 'move' | 'up', e: React.PointerEvent) {
    if (phase === 'down') (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    const next = g.handleCardPointer(
      phase,
      pointersRef.current,
      gestureRef.current,
      e.pointerId,
      e.clientX,
      e.clientY,
      tf
    );
    if (next) commit(next.panX, next.panY, next.zoom);
  }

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
        aria-label={`Card frame preview for ${filename}. Drag, pinch, or use arrow keys and plus or minus.`}
        onKeyDown={(e) => {
          const next = g.computeCardFramerKeyDelta(e.key, tf.panX, tf.panY, tf.zoom);
          if (next) {
            e.preventDefault();
            commit(next.panX, next.panY, next.zoom);
          }
        }}
        onPointerDown={(e) => onPointer('down', e)}
        onPointerMove={(e) => onPointer('move', e)}
        onPointerUp={(e) => onPointer('up', e)}
        onPointerCancel={(e) => onPointer('up', e)}
        className="sf-card-frame-box"
        style={{ aspectRatio: `${FRAME_RATIO}` }}
      >
        {isPdf && pdf.loading && !displayUrl && (
          <span className="sf-card-loading">Rendering page {pageNumber}...</span>
        )}
        {displayUrl && (
          <img
            src={displayUrl}
            alt={filename}
            draggable={false}
            style={{ ...getCropPreviewBoxStyle(activeCrop), maxWidth: 'none', userSelect: 'none' }}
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
          onClick={() => commit(0, 0, 1)}
          className="sf-adjust-btn"
          style={{ marginLeft: 'auto' }}
        >
          Reset Framing
        </button>
      </div>
    </div>
  );
}
