'use client';

import { useEffect, useState } from 'react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import { PreviewSheetGeometry, resolvePreviewNUpFacePlan } from '../../src/print-preview-helpers';

export function usePdfNUpSheet(params: {
  pdfDoc: PDFDocumentProxy;
  pageNumbers: readonly number[];
  sheetWidth: number;
  isVisible: boolean;
  isActivePage?: boolean;
  config: DocumentPrintConfig;
  customPaperSizes?: readonly CustomPaperSizeSummary[];
  capabilities?: StudioPublicCapabilities;
  canvasRefs: React.MutableRefObject<Array<HTMLCanvasElement | null>>;
  onGeometryReady?: (geometry: PreviewSheetGeometry) => void;
}) {
  const { pdfDoc, pageNumbers, sheetWidth, isVisible, config, customPaperSizes, capabilities } =
    params;
  const [pageDims, setPageDims] = useState<Array<{ w: number; h: number }>>(() =>
    pageNumbers.map(() => ({ w: 595, h: 842 }))
  );
  const plan = resolvePreviewNUpFacePlan(pageDims, config, customPaperSizes, capabilities);
  const isGrayscale = config.colorMode === 'black_and_white';

  useEffect(() => {
    if (!params.isActivePage || !params.onGeometryReady) return;
    params.onGeometryReady({
      paperWidthMm: plan.sheetWidthMm,
      paperHeightMm: plan.sheetHeightMm,
      orientation: plan.orientation,
      paperAspectRatio: plan.sheetWidthMm / Math.max(1, plan.sheetHeightMm),
      isGrayscale,
      isActualSize: false,
      scaling: 'fit_to_page',
      drawBoxPct: plan.printableBoxPct,
      printableBoxPct: plan.printableBoxPct,
      hasReportedMargins: plan.hasReportedMargins,
      exceedsPrintableBounds: false,
      scalingReliable: true,
    });
  }, [params.isActivePage, plan.sheetWidthMm, plan.sheetHeightMm, plan.orientation, isGrayscale]);

  useEffect(() => {
    if (!isVisible || !pdfDoc) return;
    let cancelled = false;
    const tasks: RenderTask[] = [];
    (async () => {
      const dims = await Promise.all(
        pageNumbers.map(async (pageNum) => {
          const pg = await pdfDoc.getPage(pageNum);
          const vp = pg.getViewport({ scale: 1 });
          return { w: vp.width, h: vp.height, pg };
        })
      );
      if (cancelled) return;
      setPageDims(dims.map((d) => ({ w: d.w, h: d.h })));
      if (sheetWidth <= 0) return;
      const resolved = resolvePreviewNUpFacePlan(dims, config, customPaperSizes, capabilities);
      const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1, 2);
      for (let i = 0; i < dims.length; i++) {
        const canvas = params.canvasRefs.current[i];
        const slot = resolved.slots[i];
        if (!canvas || !slot || cancelled) continue;
        const targetW = Math.max(32, sheetWidth * (slot.boxPct.widthPct / 100));
        const fit = targetW / Math.max(1, dims[i]!.w);
        const vp = dims[i]!.pg.getViewport({ scale: fit * dpr });
        canvas.width = Math.max(1, Math.floor(vp.width));
        canvas.height = Math.max(1, Math.floor(vp.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        const task = dims[i]!.pg.render({ canvasContext: ctx, viewport: vp, canvas });
        tasks.push(task);
        await task.promise.catch(() => {});
      }
    })();
    return () => {
      cancelled = true;
      tasks.forEach((t) => t.cancel());
    };
  }, [
    isVisible,
    pdfDoc,
    pageNumbers.join(','),
    sheetWidth,
    config.paperSize,
    config.orientation,
    config.pagesPerSheet,
    Boolean(capabilities),
  ]);

  return { plan, isGrayscale };
}
