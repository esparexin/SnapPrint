'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import { CustomPaperSizeSummary, DocumentPrintConfig } from '@snapprint/contracts';
import {
  getPreviewSheetFrameStyle,
  resolvePreviewSheetGeometry,
} from '../../src/print-preview-helpers';

interface PdfPageSheetProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  displayIndex: number;
  totalSelected: number;
  config: DocumentPrintConfig;
  customPaperSizes?: readonly CustomPaperSizeSummary[];
  registerRef?: (el: HTMLDivElement | null) => void;
}

export function PdfPageSheet({
  pdfDoc,
  pageNumber,
  displayIndex,
  totalSelected,
  config,
  customPaperSizes,
  registerRef,
}: PdfPageSheetProps) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [pageDims, setPageDims] = useState<{ w: number; h: number }>({ w: 595, h: 842 });
  const [sheetWidth, setSheetWidth] = useState<number>(0);
  const [isVisible, setIsVisible] = useState<boolean>(displayIndex === 0);
  const [renderError, setRenderError] = useState<string | null>(null);

  const geometry = resolvePreviewSheetGeometry(pageDims.w, pageDims.h, config, customPaperSizes);

  useEffect(() => {
    const el = sheetRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setIsVisible(true);
      },
      { rootMargin: '240px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const el = sheetRef.current;
    if (!el) return;
    const measure = () => {
      if (el.clientWidth > 0) setSheetWidth(el.clientWidth);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!isVisible) return;
    let cancelled = false;
    let renderTask: RenderTask | null = null;

    (async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;
        const base = page.getViewport({ scale: 1 });
        setPageDims({ w: base.width, h: base.height });

        const canvas = canvasRef.current;
        if (!canvas || sheetWidth <= 0) return;

        const targetCssW = Math.max(120, sheetWidth - 16);
        const targetCssH = Math.max(120, sheetWidth / geometry.paperAspectRatio - 16);
        const fitScale = Math.min(targetCssW / base.width, targetCssH / base.height);
        const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
        const viewport = page.getViewport({ scale: fitScale * dpr });

        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        canvas.style.width = `${Math.floor(viewport.width / dpr)}px`;
        canvas.style.height = `${Math.floor(viewport.height / dpr)}px`;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        setRenderError(null);
        renderTask = page.render({ canvasContext: ctx, viewport, canvas });
        await renderTask.promise;
      } catch (err: unknown) {
        if (cancelled) return;
        if ((err as { name?: string } | null)?.name === 'RenderingCancelledException') return;
        setRenderError('Failed to render page.');
      }
    })();

    return () => {
      cancelled = true;
      if (renderTask) renderTask.cancel();
    };
  }, [pdfDoc, pageNumber, sheetWidth, isVisible]);

  return (
    <div
      ref={(el) => {
        sheetRef.current = el;
        registerRef?.(el);
      }}
      data-page-number={pageNumber}
      className="sf-preview-sheet"
      style={getPreviewSheetFrameStyle(geometry.paperWidthMm, geometry.paperHeightMm)}
    >
      {renderError ? (
        <span className="sf-preview-page-error">{renderError}</span>
      ) : (
        <canvas
          ref={canvasRef}
          aria-label={`Print preview page ${displayIndex + 1} of ${totalSelected}`}
          className="sf-preview-canvas"
          style={{ filter: geometry.isGrayscale ? 'grayscale(100%)' : 'none' }}
        />
      )}
      {totalSelected > 1 && (
        <span className="sf-preview-page-chip" aria-hidden="true">
          {displayIndex + 1}/{totalSelected}
        </span>
      )}
    </div>
  );
}
