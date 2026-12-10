'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CustomPaperSizeSummary, DocumentPrintConfig } from '@snapprint/contracts';
import * as previewHelpers from '../../src/print-preview-helpers';
import { usePdfDocument } from '../hooks/use-pdf-document';
import { FileTextIcon } from '../s/[slug]/storefront-icons';
import { PdfPageSheet } from './pdf-page-sheet';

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
  const ready = !p.loading && !(isPdf && pdf.loading) && !activeError && !!p.blobUrl;

  useEffect(() => setActiveIndex(0), [p.config.assetId, p.config.pageSelection]);
  useEffect(() => {
    if (ready && p.onPageMetaChange)
      p.onPageMetaChange({ activeIndex: safeIndex, selectedPages: pages, isPdf });
  }, [ready, p.onPageMetaChange, safeIndex, pages, isPdf]);

  const jumpToPage = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(pages.length - 1, nextIdx));
    setActiveIndex(clamped);
    sheetRefs.current[clamped]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };
  if (p.jumpToPageRef) p.jumpToPageRef.current = jumpToPage;

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el || pages.length <= 1) return;
    const tops = pages.map((_, i) => sheetRefs.current[i]?.offsetTop ?? null);
    const fn = previewHelpers.findClosestVisiblePageIndex;
    setActiveIndex(fn(el.scrollTop, el.clientHeight, el.offsetTop, tops));
  };
  if (p.loading || (isPdf && !p.error && pdf.loading))
    return (
      <div className="sf-preview-body">
        <div role="status" aria-live="polite" className="sf-preview-status">
          <FileTextIcon size={24} />
          <span>Loading print preview...</span>
        </div>
      </div>
    );
  if (activeError)
    return (
      <div className="sf-preview-body">
        <div role="alert" className="sf-preview-error-box">
          <p className="sf-preview-error-text">{activeError}</p>
          <button type="button" onClick={p.onRetry} className="sf-preview-retry-btn">
            Retry Preview
          </button>
        </div>
      </div>
    );
  if (!p.blobUrl) return <div className="sf-preview-body" />;
  const g = previewHelpers.resolvePreviewSheetGeometry(
    imgDims.w,
    imgDims.h,
    p.config,
    p.customPaperSizes
  );
  const modeLabel = p.config.colorMode === 'black_and_white' ? 'Black & White' : 'Colour';
  const sheetStyle = previewHelpers.getPreviewSheetFrameStyle(g.paperWidthMm, g.paperHeightMm);
  const scrollCls =
    pages.length <= 1 ? 'sf-preview-scroll sf-preview-scroll--single' : 'sf-preview-scroll';

  return (
    <div className="sf-preview-surface">
      {pageInfo.error && (
        <div role="status" className="sf-preview-range-notice">
          Page range &ldquo;{p.config.pageSelection}&rdquo; is invalid ({pageInfo.error}). Showing
          all {totalPages} pages.
        </div>
      )}
      <div ref={scrollRef} onScroll={handleScroll} className={scrollCls}>
        {isPdf && pdf.pdfDoc ? (
          pages.map((pageNum, idx) => (
            <PdfPageSheet
              key={`${pageNum}-${p.config.paperSize}-${p.config.orientation}`}
              pdfDoc={pdf.pdfDoc!}
              pageNumber={pageNum}
              displayIndex={idx}
              totalSelected={pages.length}
              config={p.config}
              customPaperSizes={p.customPaperSizes}
              registerRef={(el) => void (sheetRefs.current[idx] = el)}
            />
          ))
        ) : (
          <div className="sf-preview-sheet" style={sheetStyle}>
            <img
              src={p.blobUrl}
              alt={p.filename}
              onLoad={(e) =>
                setImgDims({
                  w: e.currentTarget.naturalWidth || 1,
                  h: e.currentTarget.naturalHeight || 1,
                })
              }
              className="sf-preview-img"
              style={{ filter: g.isGrayscale ? 'grayscale(100%)' : 'none' }}
            />
          </div>
        )}
      </div>
      <div className="sf-preview-caption">
        Visual Print Preview approximates paper framing and {modeLabel} output. Actual printer
        margins may vary slightly.
      </div>
    </div>
  );
}
