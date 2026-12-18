'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import * as previewHelpers from '../../src/print-preview-helpers';
import { usePdfDocument } from '../hooks/use-pdf-document';
import { PdfPageSheet } from './pdf-page-sheet';
import { PrintPreviewImageSheet, PrintPreviewStatusView } from './print-preview-status';

export type PreviewPageMeta = {
  activeIndex: number;
  selectedPages: readonly number[];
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
  const pageInfo = useMemo(
    () =>
      isPdf
        ? previewHelpers.resolveSelectedPageNumbers(p.config.pageSelection, totalPages)
        : { pages: [1], isValid: true },
    [isPdf, p.config.pageSelection, totalPages]
  );
  const pages = pageInfo.pages;
  const safeIndex = Math.min(activeIndex, Math.max(0, pages.length - 1));
  const activeError = p.error || (isPdf ? pdf.error : null);
  const isLoading = p.loading || (isPdf && !p.error && pdf.loading);

  useEffect(() => {
    setActiveIndex(0);
    setPdfGeom(null);
  }, [
    p.config.assetId,
    p.config.pageSelection,
    p.config.paperSize,
    p.config.orientation,
    p.config.scaling,
  ]);
  useEffect(() => {
    if (!isLoading && !activeError && p.blobUrl && p.onPageMetaChange)
      p.onPageMetaChange({ activeIndex: safeIndex, selectedPages: pages, isPdf });
  }, [isLoading, activeError, p.blobUrl, p.onPageMetaChange, safeIndex, pages, isPdf]);

  if (p.jumpToPageRef) {
    p.jumpToPageRef.current = (nextIdx: number) => {
      const clamped = Math.max(0, Math.min(pages.length - 1, nextIdx));
      setActiveIndex(clamped);
      sheetRefs.current[clamped]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    };
  }
  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el || pages.length <= 1) return;
    const tops = pages.map((_, i) => sheetRefs.current[i]?.offsetTop ?? null);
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
    pages.length <= 1 ? 'sf-preview-scroll sf-preview-scroll--single' : 'sf-preview-scroll';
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
          pages.map((pageNum, idx) => (
            <PdfPageSheet
              key={`${pageNum}-${p.config.paperSize}-${p.config.orientation}-${p.config.scaling}`}
              pdfDoc={pdf.pdfDoc!}
              pageNumber={pageNum}
              displayIndex={idx}
              totalSelected={pages.length}
              config={p.config}
              customPaperSizes={p.customPaperSizes}
              capabilities={p.capabilities}
              isActivePage={idx === safeIndex}
              onGeometryReady={setPdfGeom}
              registerRef={(el) => void (sheetRefs.current[idx] = el)}
            />
          ))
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
