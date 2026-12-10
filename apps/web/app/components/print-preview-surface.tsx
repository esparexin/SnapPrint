'use client';

import React, { useEffect, useRef, useState } from 'react';
import { CustomPaperSizeSummary, DocumentPrintConfig } from '@snapprint/contracts';
import * as previewHelpers from '../../src/print-preview-helpers';
import { usePdfDocument } from '../hooks/use-pdf-document';
import { FileTextIcon } from '../s/[slug]/storefront-icons';
import { PdfPageSheet } from './pdf-page-sheet';
import { PrintPreviewToolbar } from './print-preview-toolbar';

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
}

export function PrintPreviewSurface(props: PrintPreviewSurfaceProps) {
  const { blob, blobUrl, mimeType, filename, pageCount, config, customPaperSizes } = props;
  const { loading, error, onRetry } = props;
  const isPdf = previewHelpers.isPdfAsset(filename, mimeType);
  const {
    pdfDoc,
    numPages,
    loading: pdfLoading,
    error: pdfError,
  } = usePdfDocument(blob, isPdf && !loading && !error);
  const [imgDims, setImgDims] = useState<{ w: number; h: number }>({ w: 1, h: 1 });
  const [activeIndex, setActiveIndex] = useState(0);
  const sheetRefs = useRef<Array<HTMLDivElement | null>>([]);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const totalPages = isPdf ? numPages || Math.max(1, pageCount) : 1;
  const pageSelectionInfo = isPdf
    ? previewHelpers.resolveSelectedPageNumbers(config.pageSelection, totalPages)
    : { pages: [1], isValid: true };
  const selectedPages = pageSelectionInfo.pages;
  const safeIndex = Math.min(activeIndex, Math.max(0, selectedPages.length - 1));

  useEffect(() => {
    setActiveIndex(0);
  }, [config.assetId, config.pageSelection]);

  const jumpToPage = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(selectedPages.length - 1, nextIdx));
    setActiveIndex(clamped);
    sheetRefs.current[clamped]?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el || selectedPages.length <= 1) return;
    const tops = selectedPages.map((_, i) => sheetRefs.current[i]?.offsetTop ?? null);
    setActiveIndex(
      previewHelpers.findClosestVisiblePageIndex(el.scrollTop, el.clientHeight, el.offsetTop, tops)
    );
  };
  if (loading || (isPdf && !error && pdfLoading))
    return (
      <div className="sf-preview-body">
        <div role="status" aria-live="polite" className="sf-preview-status">
          <FileTextIcon size={24} />
          <span>Loading print preview...</span>
        </div>
      </div>
    );
  const activeError = error || (isPdf ? pdfError : null);
  if (activeError)
    return (
      <div className="sf-preview-body">
        <div role="alert" className="sf-preview-error-box">
          <p className="sf-preview-error-text">{activeError}</p>
          <button type="button" onClick={onRetry} className="sf-preview-retry-btn">
            Retry Preview
          </button>
        </div>
      </div>
    );
  if (!blobUrl) return <div className="sf-preview-body" />;
  const imgGeom = previewHelpers.resolvePreviewSheetGeometry(
    imgDims.w,
    imgDims.h,
    config,
    customPaperSizes
  );
  const modeLabel = config.colorMode === 'black_and_white' ? 'Black & White' : 'Colour';
  const onImgLoad = (e: React.SyntheticEvent<HTMLImageElement>) =>
    setImgDims({ w: e.currentTarget.naturalWidth || 1, h: e.currentTarget.naturalHeight || 1 });
  const sheetStyle = previewHelpers.getPreviewSheetFrameStyle(
    imgGeom.paperWidthMm,
    imgGeom.paperHeightMm
  );
  const scrollCls =
    selectedPages.length <= 1 ? 'sf-preview-scroll sf-preview-scroll--single' : 'sf-preview-scroll';

  return (
    <div className="sf-preview-surface">
      <PrintPreviewToolbar
        activeIndex={safeIndex}
        selectedPages={selectedPages}
        isPdf={isPdf}
        onJumpToPage={jumpToPage}
      />
      {pageSelectionInfo.error && (
        <div role="status" className="sf-preview-range-notice">
          Page range &ldquo;{config.pageSelection}&rdquo; is invalid ({pageSelectionInfo.error}).
          Showing all {totalPages} pages.
        </div>
      )}
      <div ref={scrollRef} onScroll={handleScroll} className={scrollCls}>
        {isPdf && pdfDoc ? (
          selectedPages.map((pageNum, idx) => (
            <PdfPageSheet
              key={`${pageNum}-${config.paperSize}-${config.orientation}`}
              pdfDoc={pdfDoc}
              pageNumber={pageNum}
              displayIndex={idx}
              totalSelected={selectedPages.length}
              config={config}
              customPaperSizes={customPaperSizes}
              registerRef={(el) => void (sheetRefs.current[idx] = el)}
            />
          ))
        ) : (
          <div className="sf-preview-sheet" style={sheetStyle}>
            <img
              src={blobUrl}
              alt={filename}
              onLoad={onImgLoad}
              className="sf-preview-img"
              style={{ filter: imgGeom.isGrayscale ? 'grayscale(100%)' : 'none' }}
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
