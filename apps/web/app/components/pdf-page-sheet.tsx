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
  pdfPointsToMm,
  PreviewSheetGeometry,
  resolvePreviewSheetGeometry,
} from '../../src/print-preview-helpers';
import { useContainerWidth, usePdfCanvasPage } from '../hooks/use-pdf-canvas-page';

interface PdfPageSheetProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  displayIndex: number;
  totalSelected: number;
  config: DocumentPrintConfig;
  customPaperSizes?: readonly CustomPaperSizeSummary[];
  capabilities?: StudioPublicCapabilities;
  isActivePage?: boolean;
  onGeometryReady?: (geometry: PreviewSheetGeometry) => void;
  registerRef?: (el: HTMLDivElement | null) => void;
}

export function PdfPageSheet(props: PdfPageSheetProps) {
  const {
    pdfDoc,
    pageNumber,
    displayIndex,
    totalSelected,
    config,
    customPaperSizes,
    capabilities,
  } = props;
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sheetWidth = useContainerWidth(sheetRef, 0);
  const [isVisible, setIsVisible] = useState(displayIndex === 0);

  useEffect(() => {
    const el = sheetRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => entries.some((e) => e.isIntersecting) && setIsVisible(true),
      { rootMargin: '240px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { pageDims, renderError } = usePdfCanvasPage({
    pdfDoc,
    pageNumber,
    canvasRef,
    enabled: isVisible,
    containerWidth: sheetWidth,
    depsKey: `${config.paperSize}-${config.orientation}-${config.scaling}-${capabilities ? 'caps' : 'none'}`,
    computeTargetBox: (baseW, baseH, width) => {
      const g = resolvePreviewSheetGeometry(baseW, baseH, config, customPaperSizes, {
        contentWidthMm: pdfPointsToMm(baseW),
        contentHeightMm: pdfPointsToMm(baseH),
        hasReliablePhysicalSize: true,
        capabilities,
      });
      return {
        width: Math.max(40, width * (g.drawBoxPct.widthPct / 100)),
        height: Math.max(40, (width / g.paperAspectRatio) * (g.drawBoxPct.heightPct / 100)),
      };
    },
  });

  const geometry = resolvePreviewSheetGeometry(pageDims.w, pageDims.h, config, customPaperSizes, {
    contentWidthMm: pdfPointsToMm(pageDims.w),
    contentHeightMm: pdfPointsToMm(pageDims.h),
    hasReliablePhysicalSize: true,
    capabilities,
  });

  useEffect(() => {
    if (props.isActivePage) props.onGeometryReady?.(geometry);
  }, [
    props.isActivePage,
    geometry.paperWidthMm,
    geometry.paperHeightMm,
    geometry.scaling,
    geometry.exceedsPrintableBounds,
    props.onGeometryReady,
  ]);

  return (
    <div
      ref={(el) => {
        sheetRef.current = el;
        props.registerRef?.(el);
      }}
      data-page-number={pageNumber}
      className="sf-preview-sheet"
      style={getPreviewSheetFrameStyle(geometry.paperWidthMm, geometry.paperHeightMm)}
    >
      {geometry.hasReportedMargins && (
        <div
          aria-hidden="true"
          className="sf-preview-margin-guide"
          style={boxPctToStyle(geometry.printableBoxPct)}
        />
      )}
      <div className="sf-preview-draw-box" style={boxPctToStyle(geometry.drawBoxPct)}>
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
      </div>
      {totalSelected > 1 && (
        <span className="sf-preview-page-chip" aria-hidden="true">
          {displayIndex + 1}/{totalSelected}
        </span>
      )}
    </div>
  );
}
