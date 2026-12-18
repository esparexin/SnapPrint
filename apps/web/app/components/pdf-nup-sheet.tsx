'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import {
  boxPctToStyle,
  getPreviewSheetFrameStyle,
  PreviewSheetGeometry,
} from '../../src/print-preview-helpers';
import { useContainerWidth } from '../hooks/use-pdf-canvas-page';
import { usePdfNUpSheet } from '../hooks/use-pdf-nup-sheet';
import { PdfPageSheet } from './pdf-page-sheet';

interface PdfNUpSheetProps {
  pdfDoc: PDFDocumentProxy;
  pageNumbers: readonly number[];
  displayIndex: number;
  totalSheets: number;
  config: DocumentPrintConfig;
  customPaperSizes?: readonly CustomPaperSizeSummary[];
  capabilities?: StudioPublicCapabilities;
  isActivePage?: boolean;
  onGeometryReady?: (geometry: PreviewSheetGeometry) => void;
  registerRef?: (el: HTMLDivElement | null) => void;
}

export function PdfNUpSheet(p: PdfNUpSheetProps) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const canvasRefs = useRef<Array<HTMLCanvasElement | null>>([]);
  const sheetWidth = useContainerWidth(sheetRef, 0);
  const [isVisible, setIsVisible] = useState(p.displayIndex === 0);

  useEffect(() => {
    const el = sheetRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return void setIsVisible(true);
    const observer = new IntersectionObserver(
      (entries) => entries.some((e) => e.isIntersecting) && setIsVisible(true),
      { rootMargin: '240px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { plan, isGrayscale } = usePdfNUpSheet({ ...p, sheetWidth, isVisible, canvasRefs });

  return (
    <div
      ref={(el) => {
        sheetRef.current = el;
        p.registerRef?.(el);
      }}
      data-sheet-pages={p.pageNumbers.join(',')}
      className="sf-preview-sheet"
      style={getPreviewSheetFrameStyle(plan.sheetWidthMm, plan.sheetHeightMm)}
    >
      {plan.hasReportedMargins && (
        <div
          aria-hidden="true"
          className="sf-preview-margin-guide"
          style={boxPctToStyle(plan.printableBoxPct)}
        />
      )}
      {plan.slots.map((slot, idx) => (
        <div
          key={p.pageNumbers[idx]}
          className="sf-preview-draw-box"
          style={boxPctToStyle(slot.boxPct)}
        >
          <canvas
            ref={(el) => void (canvasRefs.current[idx] = el)}
            aria-label={`Print preview sheet ${p.displayIndex + 1} slot ${idx + 1} page ${p.pageNumbers[idx]}`}
            className="sf-preview-canvas"
            style={{ filter: isGrayscale ? 'grayscale(100%)' : 'none' }}
          />
        </div>
      ))}
      {p.totalSheets > 1 && (
        <span className="sf-preview-page-chip" aria-hidden="true">
          {p.displayIndex + 1}/{p.totalSheets}
        </span>
      )}
    </div>
  );
}

export function PdfPreviewSheetList(p: {
  pdfDoc: PDFDocumentProxy;
  sheetGroups: readonly number[][];
  totalSelectedPages: number;
  pagesPerSheet: number;
  safeIndex: number;
  config: DocumentPrintConfig;
  customPaperSizes?: readonly CustomPaperSizeSummary[];
  capabilities?: StudioPublicCapabilities;
  onGeometryReady: (g: PreviewSheetGeometry) => void;
  registerSheetRef: (idx: number, el: HTMLDivElement | null) => void;
}) {
  return (
    <>
      {p.sheetGroups.map((group, idx) =>
        p.pagesPerSheet > 1 ? (
          <PdfNUpSheet
            key={`${group.join(',')}-${p.pagesPerSheet}-${p.config.paperSize}-${p.config.orientation}`}
            pdfDoc={p.pdfDoc}
            pageNumbers={group}
            displayIndex={idx}
            totalSheets={p.sheetGroups.length}
            config={p.config}
            customPaperSizes={p.customPaperSizes}
            capabilities={p.capabilities}
            isActivePage={idx === p.safeIndex}
            onGeometryReady={p.onGeometryReady}
            registerRef={(el) => p.registerSheetRef(idx, el)}
          />
        ) : (
          <PdfPageSheet
            key={`${group[0]}-${p.config.paperSize}-${p.config.orientation}-${p.config.scaling}`}
            pdfDoc={p.pdfDoc}
            pageNumber={group[0]!}
            displayIndex={idx}
            totalSelected={p.totalSelectedPages}
            config={p.config}
            customPaperSizes={p.customPaperSizes}
            capabilities={p.capabilities}
            isActivePage={idx === p.safeIndex}
            onGeometryReady={p.onGeometryReady}
            registerRef={(el) => p.registerSheetRef(idx, el)}
          />
        )
      )}
    </>
  );
}
