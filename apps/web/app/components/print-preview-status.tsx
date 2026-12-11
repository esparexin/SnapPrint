'use client';

import React from 'react';
import * as previewHelpers from '../../src/print-preview-helpers';
import { FileTextIcon } from '../s/[slug]/storefront-icons';

export function PrintPreviewStatusView({
  loading,
  error,
  onRetry,
}: {
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  if (loading) {
    return (
      <div className="sf-preview-body">
        <div role="status" aria-live="polite" className="sf-preview-status">
          <FileTextIcon size={24} />
          <span>Loading print preview...</span>
        </div>
      </div>
    );
  }
  return (
    <div className="sf-preview-body">
      <div role="alert" className="sf-preview-error-box">
        <p className="sf-preview-error-text">{error}</p>
        <button type="button" onClick={onRetry} className="sf-preview-retry-btn">
          Retry Preview
        </button>
      </div>
    </div>
  );
}

export function PrintPreviewImageSheet({
  blobUrl,
  filename,
  geometry,
  onImageLoad,
}: {
  blobUrl: string;
  filename: string;
  geometry: previewHelpers.PreviewSheetGeometry;
  onImageLoad: (w: number, h: number) => void;
}) {
  const sheetStyle = previewHelpers.getPreviewSheetFrameStyle(
    geometry.paperWidthMm,
    geometry.paperHeightMm
  );
  return (
    <div className="sf-preview-sheet" style={sheetStyle}>
      {geometry.hasReportedMargins && (
        <div
          aria-hidden="true"
          className="sf-preview-margin-guide"
          style={previewHelpers.boxPctToStyle(geometry.printableBoxPct)}
        />
      )}
      <div
        className="sf-preview-draw-box"
        style={previewHelpers.boxPctToStyle(geometry.drawBoxPct)}
      >
        <img
          src={blobUrl}
          alt={filename}
          onLoad={(e) =>
            onImageLoad(e.currentTarget.naturalWidth || 1, e.currentTarget.naturalHeight || 1)
          }
          className="sf-preview-img"
          style={{ filter: geometry.isGrayscale ? 'grayscale(100%)' : 'none' }}
        />
      </div>
    </div>
  );
}
