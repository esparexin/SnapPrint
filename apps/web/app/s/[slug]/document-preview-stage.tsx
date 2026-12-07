'use client';

import React, { useMemo, useState } from 'react';
import { parsePageRange } from '@snapprint/domain';
import { usePdfPagePreviews } from './use-pdf-page-previews';

interface Props {
  blobUrl: string;
  fallbackPreviewUrl: string;
  filename: string;
  isPdf: boolean;
  pageCount: number;
  pageSelection: string;
}

export function DocumentPreviewStage({
  blobUrl,
  fallbackPreviewUrl,
  filename,
  isPdf,
  pageCount,
  pageSelection,
}: Props) {
  const [fitToScreen, setFitToScreen] = useState(true);
  const [pageIdx, setPageIdx] = useState(0);

  const selectedPages = useMemo(() => {
    const parsed = parsePageRange(pageSelection, Math.max(1, pageCount));
    return parsed.valid && parsed.pages.length > 0 ? parsed.pages : [1];
  }, [pageSelection, pageCount]);

  const safeIdx = Math.min(pageIdx, Math.max(0, selectedPages.length - 1));
  const currentPage = selectedPages[safeIdx] ?? 1;
  const reqs = useMemo(
    () =>
      isPdf
        ? [
            {
              key: 'active',
              url: blobUrl,
              pageNumber: currentPage,
              maxEdgePx: fitToScreen ? 1000 : 1440,
            },
          ]
        : [],
    [isPdf, blobUrl, currentPage, fitToScreen]
  );
  const pdf = usePdfPagePreviews(reqs);
  const renderedPdf = pdf.pages.active;
  const pdfFailed = Boolean(pdf.errors.active);
  const imgUrl = isPdf ? renderedPdf?.objectUrl : blobUrl;
  const imgStyle: React.CSSProperties = fitToScreen
    ? { maxWidth: '100%', maxHeight: 'min(460px, 56vh)', objectFit: 'contain', display: 'block' }
    : { maxWidth: 'none', width: renderedPdf?.widthPx, display: 'block' };

  return (
    <div className="sf-preview-stage">
      <div className="sf-preview-toolbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {isPdf && selectedPages.length > 1 && (
            <>
              <button
                type="button"
                disabled={safeIdx <= 0}
                onClick={() => setPageIdx((i) => Math.max(0, i - 1))}
                className="sf-adjust-btn"
              >
                Prev
              </button>
              <span style={{ fontSize: 12, color: '#475569' }}>
                Page {currentPage} ({safeIdx + 1}/{selectedPages.length})
              </span>
              <button
                type="button"
                disabled={safeIdx >= selectedPages.length - 1}
                onClick={() => setPageIdx((i) => Math.min(selectedPages.length - 1, i + 1))}
                className="sf-adjust-btn"
              >
                Next
              </button>
            </>
          )}
        </div>
        <button
          type="button"
          aria-pressed={fitToScreen}
          onClick={() => setFitToScreen((v) => !v)}
          className={fitToScreen ? 'sf-adjust-btn sf-adjust-btn--active' : 'sf-adjust-btn'}
        >
          Fit to Screen
        </button>
      </div>
      <div
        className={
          fitToScreen ? 'sf-preview-viewport' : 'sf-preview-viewport sf-preview-viewport--natural'
        }
      >
        {isPdf && pdf.loading && !renderedPdf && !pdfFailed && (
          <span role="status" style={{ fontSize: 13, color: '#64748b', padding: 24 }}>
            Rendering page {currentPage}...
          </span>
        )}
        {imgUrl && <img src={imgUrl} alt={`${filename} page ${currentPage}`} style={imgStyle} />}
        {isPdf && pdfFailed && (
          <iframe
            src={`${blobUrl}#page=${currentPage}`}
            title={filename}
            style={{ width: '100%', height: 420, maxHeight: 'min(420px, 52vh)', border: 'none' }}
          />
        )}
      </div>
      {isPdf && (
        <div style={{ padding: '0 12px 6px', fontSize: '11.5px', color: '#64748b' }}>
          <a
            href={blobUrl || fallbackPreviewUrl}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: '#0284c7', fontWeight: 600 }}
          >
            Open PDF in new tab
          </a>
        </div>
      )}
    </div>
  );
}
