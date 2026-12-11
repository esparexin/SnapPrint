'use client';

import { useEffect, useState } from 'react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';

interface TargetBoxPx {
  width: number;
  height: number;
}

export function useContainerWidth(
  ref: React.RefObject<HTMLElement | null>,
  initialWidth = 0
): number {
  const [width, setWidth] = useState(initialWidth);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      if (el.clientWidth > 0) setWidth(el.clientWidth);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);

  return width;
}

export function usePdfCanvasPage(params: {
  pdfDoc: PDFDocumentProxy | null;
  pageNumber: number;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  enabled: boolean;
  containerWidth: number;
  computeTargetBox: (baseW: number, baseH: number, width: number) => TargetBoxPx;
  depsKey: string;
}) {
  const { pdfDoc, pageNumber, canvasRef, enabled, containerWidth, computeTargetBox, depsKey } =
    params;
  const [pageDims, setPageDims] = useState({ w: 595, h: 842 });
  const [renderError, setRenderError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || !pdfDoc) return;
    let cancelled = false;
    let renderTask: RenderTask | null = null;
    (async () => {
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;
        const base = page.getViewport({ scale: 1 });
        setPageDims({ w: base.width, h: base.height });
        const canvas = canvasRef.current;
        if (!canvas || containerWidth <= 0) return;

        const target = computeTargetBox(base.width, base.height, containerWidth);
        const fitScale = Math.min(target.width / base.width, target.height / base.height);
        const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
        const viewport = page.getViewport({ scale: fitScale * dpr });

        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        setRenderError(null);
        renderTask = page.render({ canvasContext: ctx, viewport, canvas });
        await renderTask.promise;
      } catch (err: unknown) {
        if (
          !cancelled &&
          (err as { name?: string } | null)?.name !== 'RenderingCancelledException'
        ) {
          setRenderError('Failed to render page.');
        }
      }
    })();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDoc, pageNumber, enabled, containerWidth, depsKey]);

  return { pageDims, renderError };
}
