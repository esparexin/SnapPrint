'use client';

import React, { useRef, useState } from 'react';
import {
  CustomPaperSizeSummary,
  DocumentPrintConfig,
  SmartPaperLayout,
  StudioPublicCapabilities,
} from '@snapprint/contracts';
import { isSupportedSmartPaperImage } from '@snapprint/domain';
import { PreviewPageMeta, PrintPreviewSurface } from '../../components/print-preview-surface';
import { SmartPaperPreviewSurface } from '../../components/smart-paper-preview-surface';
import { useCustomerDocumentPreview } from '../../hooks/use-customer-document-preview';
import { deriveStorefrontPreviewPanelMeta } from '../../../src/print-preview-labels';
import { UploadedDocInfo } from './document-print-workflow-helpers';
import { resolveFormatLabel } from './format-size-label';

interface StorefrontPreviewPanelProps {
  slug: string;
  sessionId: string;
  token: string;
  doc: UploadedDocInfo;
  config: DocumentPrintConfig;
  docs: UploadedDocInfo[];
  customPaperSizes?: readonly CustomPaperSizeSummary[];
  capabilities?: StudioPublicCapabilities;
  smartPaperLayout?: SmartPaperLayout;
  onEditImage?: () => void;
}

export function StorefrontPreviewPanel({
  slug,
  sessionId,
  token,
  doc,
  config,
  docs,
  customPaperSizes,
  capabilities,
  smartPaperLayout,
  onEditImage,
}: StorefrontPreviewPanelProps) {
  const preview = useCustomerDocumentPreview(
    slug,
    sessionId,
    config.assetId,
    token,
    doc.previewUrl
  );
  const resolvedMime = preview.mimeType ?? doc.mimeType;
  const isImage = isSupportedSmartPaperImage(doc.filename, resolvedMime);
  const hasLayoutPreview = Boolean(
    smartPaperLayout &&
      isImage &&
      smartPaperLayout.placements.some((p) => p.assetId === config.assetId)
  );
  const [pageMeta, setPageMeta] = useState<PreviewPageMeta | null>(null);
  const jumpToPageRef = useRef<((nextIdx: number) => void) | null>(null);
  const sizeLabel = resolveFormatLabel(config.paperSize, customPaperSizes);
  const { perSheet, total, safeIdx, metaSummary } = deriveStorefrontPreviewPanelMeta({
    filename: doc.filename,
    resolvedMime,
    docPageCount: doc.pageCount,
    config,
    sizeLabel,
    pageMeta,
    customPaperSizes,
  });

  return (
    <div className="sf-inline-preview-card">
      <div className="sf-inline-preview-hdr">
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="sf-inline-preview-title" title={doc.filename}>
            {doc.filename}
          </div>
          <div className="sf-inline-preview-meta">{metaSummary}</div>
        </div>
        {isImage && onEditImage && (
          <button type="button" onClick={onEditImage} className="sf-secondary-btn">
            Edit Image
          </button>
        )}
      </div>
      <div className="sf-inline-preview-stage">
        {hasLayoutPreview && smartPaperLayout ? (
          <SmartPaperPreviewSurface
            {...{
              layout: smartPaperLayout,
              assetId: config.assetId,
              docs,
              customPaperSizes,
              jumpToPageRef,
            }}
            onPageMetaChange={setPageMeta}
          />
        ) : (
          <PrintPreviewSurface
            {...preview}
            filename={doc.filename}
            pageCount={doc.pageCount}
            config={config}
            customPaperSizes={customPaperSizes}
            capabilities={capabilities}
            docPhysicalMeta={doc}
            onRetry={preview.retry}
            jumpToPageRef={jumpToPageRef}
            onPageMetaChange={setPageMeta}
          />
        )}
      </div>
      <div className="sf-inline-preview-ftr">
        <span className="sf-preview-page-indicator" aria-live="polite">
          {perSheet > 1 ? `Sheet ${safeIdx + 1} of ${total}` : `Page ${safeIdx + 1} of ${total}`} ·
          Copies: {config.copies}
        </span>
        {total > 1 && (
          <div className="sf-preview-nav-group">
            <button
              type="button"
              onClick={() => jumpToPageRef.current?.(safeIdx - 1)}
              disabled={safeIdx <= 0}
              aria-label="Previous page"
              className="sf-preview-nav-btn"
            >
              Prev
            </button>
            <button
              type="button"
              onClick={() => jumpToPageRef.current?.(safeIdx + 1)}
              disabled={safeIdx >= total - 1}
              aria-label="Next page"
              className="sf-preview-nav-btn"
            >
              Next
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
