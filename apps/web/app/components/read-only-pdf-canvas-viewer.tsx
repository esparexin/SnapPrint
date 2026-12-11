'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useContainerWidth, usePdfCanvasPage } from '../hooks/use-pdf-canvas-page';
import { usePdfDocument } from '../hooks/use-pdf-document';

const NAV_BTN_STYLE: React.CSSProperties = {
  minHeight: '44px',
  padding: '6px 14px',
  borderRadius: '6px',
  border: '1px solid #cbd5e1',
  backgroundColor: '#ffffff',
  color: '#0f172a',
  fontWeight: 600,
};

export function ReadOnlyPdfCanvasViewer({
  blob,
  filename,
}: {
  blob: Blob | null;
  filename: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { pdfDoc, numPages, loading, error } = usePdfDocument(blob, Boolean(blob));
  const [pageNumber, setPageNumber] = useState(1);
  const containerWidth = useContainerWidth(containerRef, 560);

  useEffect(() => setPageNumber(1), [blob]);

  const safePage = Math.max(1, Math.min(Math.max(1, numPages), pageNumber));
  const { renderError } = usePdfCanvasPage({
    pdfDoc,
    pageNumber: safePage,
    canvasRef,
    enabled: Boolean(pdfDoc && numPages > 0),
    containerWidth,
    depsKey: `readonly-${safePage}-${numPages}`,
    computeTargetBox: (baseW, baseH, width) => {
      const targetW = Math.max(160, width - 24);
      return { width: targetW, height: (targetW / Math.max(1, baseW)) * Math.max(1, baseH) };
    },
  });

  const activeError = error || renderError;

  return (
    <div style={{ margin: '10px 0' }}>
      <div
        ref={containerRef}
        role="region"
        aria-label={`Read-only PDF preview: ${filename}`}
        style={{
          border: '1px solid #e2e8f0',
          borderRadius: '8px',
          backgroundColor: '#f8fafc',
          padding: '12px',
          maxHeight: '420px',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
        }}
      >
        {activeError ? (
          <div role="alert" style={{ color: '#991b1b', fontSize: '13px', padding: '24px 12px' }}>
            {activeError}
          </div>
        ) : (
          <>
            {loading && (
              <div role="status" style={{ color: '#475569', fontSize: '13px', padding: '16px 0' }}>
                Rendering document preview...
              </div>
            )}
            <canvas
              ref={canvasRef}
              aria-label={`${filename} page ${safePage}${numPages > 0 ? ` of ${numPages}` : ''}`}
              style={{ maxWidth: '100%', height: 'auto', backgroundColor: '#ffffff' }}
            />
          </>
        )}
      </div>
      {numPages > 1 && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            gap: '12px',
            marginTop: '8px',
          }}
        >
          <button
            type="button"
            onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
            disabled={safePage <= 1}
            style={{
              ...NAV_BTN_STYLE,
              cursor: safePage <= 1 ? 'not-allowed' : 'pointer',
              opacity: safePage <= 1 ? 0.5 : 1,
            }}
          >
            Prev
          </button>
          <span aria-live="polite" style={{ fontSize: '13px', color: '#475569', fontWeight: 600 }}>
            Page {safePage} of {numPages}
          </span>
          <button
            type="button"
            onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
            disabled={safePage >= numPages}
            style={{
              ...NAV_BTN_STYLE,
              cursor: safePage >= numPages ? 'not-allowed' : 'pointer',
              opacity: safePage >= numPages ? 0.5 : 1,
            }}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
