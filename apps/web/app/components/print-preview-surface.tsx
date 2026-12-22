'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import * as previewHelpers from '../../src/print-preview-helpers';
import { usePdfDocument } from '../hooks/use-pdf-document';
import { PdfPreviewSheetList } from './pdf-nup-sheet';
import { PrintPreviewImageSheet, PrintPreviewStatusView } from './print-preview-status';

export type PreviewPageMeta = {
  activeIndex: number;
  selectedPages: readonly number[];
  sheetCount?: number;
  pagesPerSheet?: number;
  isPdf: boolean;
};

interface PrintPreviewSurfaceProps {
  blob: Blob | null;
  blobUrl: string | null;
  mimeType: string | null;
  filename: string;
  pageCount: number;
  config: DocumentPrintConfig;
  customPaperSizes?: readonly CustomPaperSizeSummary[];
  capabilities?: StudioPublicCapabilities;
  docPhysicalMeta?: previewHelpers.PreviewGeometryOptions;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  jumpToPageRef?: React.MutableRefObject<((nextIdx: number) => void) | null>;
  onPageMetaChange?: (meta: PreviewPageMeta) => void;
}

export function PrintPreviewSurface(p: PrintPreviewSurfaceProps) {
  const isPdf = previewHelpers.isPdfAsset(p.filename, p.mimeType);
  const pdf = usePdfDocument(p.blob, isPdf && !p.loading && !p.error);
  const [imgDims, setImgDims] = useState({ w: 1, h: 1 });
  const [activeIndex, setActiveIndex] = useState(0);
  const [pdfGeom, setPdfGeom] = useState<previewHelpers.PreviewSheetGeometry | null>(null);
  const sheetRefs = useRef<Array<HTMLDivElement | null>>([]);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const totalPages = isPdf ? pdf.numPages || Math.max(1, p.pageCount) : 1;
  const { pageInfo, pages, pagesPerSheet, sheetGroups, faceCount } = useMemo(
    () => previewHelpers.resolvePreviewSheetGroups(isPdf, p.config, totalPages),
    [isPdf, p.config.pageSelection, p.config.pagesPerSheet, totalPages]
  );
  const safeIndex = Math.min(activeIndex, Math.max(0, faceCount - 1));
  const activeError = p.error || (isPdf ? pdf.error : null);
  const isLoading = p.loading || (isPdf && !p.error && pdf.loading);
  const resetKey = `${p.config.assetId}|${p.config.pageSelection}|${p.config.pagesPerSheet}|${p.config.paperSize}|${p.config.orientation}|${p.config.scaling}`;
  const metaPayload = useMemo(
    () => ({
      activeIndex: safeIndex,
      selectedPages: pages,
      sheetCount: faceCount,
      pagesPerSheet,
      isPdf,
    }),
    [safeIndex, pages, faceCount, pagesPerSheet, isPdf]
  );
  useEffect(() => {
    setActiveIndex(0);
    setPdfGeom(null);
  }, [resetKey]);
  useEffect(() => {
    if (!isLoading && !activeError && p.blobUrl) p.onPageMetaChange?.(metaPayload);
  }, [isLoading, activeError, p.blobUrl, p.onPageMetaChange, metaPayload]);

  if (p.jumpToPageRef) {
    p.jumpToPageRef.current = (nextIdx: number) => {
      const clamped = Math.max(0, Math.min(faceCount - 1, nextIdx));
      setActiveIndex(clamped);
      sheetRefs.current[clamped]?.scrollIntoView({
        behavior: previewHelpers.resolvePreviewScrollBehavior(),
        block: 'nearest',
      });
    };
  }
  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el || faceCount <= 1) return;
    const tops = sheetGroups.map((_, i) => sheetRefs.current[i]?.offsetTop ?? null);
    setActiveIndex(
      previewHelpers.findClosestVisiblePageIndex(el.scrollTop, el.clientHeight, el.offsetTop, tops)
    );
  };
  if (isLoading || activeError)
    return <PrintPreviewStatusView loading={isLoading} error={activeError} onRetry={p.onRetry} />;
  if (!p.blobUrl) return <div className="sf-preview-body" />;

  const fallbackGeom = previewHelpers.resolvePreviewSheetGeometry(
    imgDims.w,
    imgDims.h,
    p.config,
    p.customPaperSizes,
    { ...p.docPhysicalMeta, capabilities: p.capabilities }
  );
  const activeGeom = isPdf && pdfGeom ? pdfGeom : fallbackGeom;
  const notice = previewHelpers.resolvePreviewNotice(
    pageInfo.error,
    p.config.pageSelection,
    totalPages,
    activeGeom,
    pageInfo.isUnconfirmed
  );
  const scrollCls =
    faceCount <= 1 ? 'sf-preview-scroll sf-preview-scroll--single' : 'sf-preview-scroll';
  const caption = previewHelpers.formatPreviewCaption(activeGeom);

  return (
    <div className="sf-preview-surface">
      {notice && (
        <div role="status" className="sf-preview-range-notice">
          {notice}
        </div>
      )}
      <div ref={scrollRef} onScroll={handleScroll} className={scrollCls}>
        {isPdf && pdf.pdfDoc ? (
          <PdfPreviewSheetList
            pdfDoc={pdf.pdfDoc}
            sheetGroups={sheetGroups}
            totalSelectedPages={pages.length}
            pagesPerSheet={pagesPerSheet}
            safeIndex={safeIndex}
            config={p.config}
            customPaperSizes={p.customPaperSizes}
            capabilities={p.capabilities}
            onGeometryReady={setPdfGeom}
            registerSheetRef={(idx, el) => void (sheetRefs.current[idx] = el)}
          />
        ) : (
          <PrintPreviewImageSheet
            blobUrl={p.blobUrl}
            filename={p.filename}
            geometry={fallbackGeom}
            onImageLoad={(w, h) => setImgDims({ w, h })}
          />
        )}
      </div>
      {caption && <div className="sf-preview-caption">{caption}</div>}
    </div>
  );
}
