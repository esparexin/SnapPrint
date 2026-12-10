'use client';

import React from 'react';
import { DocumentPrintConfig } from '@snapprint/contracts';
import { resolveSelectedPageNumbers } from '../../../src/print-preview-helpers';

interface DocumentPreviewFooterProps {
  config: DocumentPrintConfig;
  pageCount?: number;
  activeIndex?: number;
  selectedPages?: readonly number[];
  isPdf?: boolean;
  onJumpToPage?: (nextIdx: number) => void;
  onAdjust?: () => void;
}

export function DocumentPreviewFooter({
  config,
  pageCount,
  activeIndex = 0,
  selectedPages,
  isPdf,
  onJumpToPage,
  onAdjust,
}: DocumentPreviewFooterProps) {
  const pages =
    selectedPages ??
    resolveSelectedPageNumbers(config.pageSelection, Math.max(1, pageCount ?? 1)).pages;
  const total = pages.length;
  const safeIdx = Math.max(0, Math.min(total - 1, activeIndex));
  const sourcePage = pages[safeIdx];
  const showSource =
    Boolean(isPdf || (pageCount && pageCount > 1)) &&
    sourcePage !== undefined &&
    sourcePage !== safeIdx + 1;
  const showNav = total > 1 && onJumpToPage;

  return (
    <div className="sf-preview-footer">
      <span className="sf-preview-page-indicator" aria-live="polite">
        Page {safeIdx + 1} of {total}
        {showSource ? ` (Source p.${sourcePage})` : ''} · Copies: {config.copies}
      </span>
      {(showNav || onAdjust) &&
        (showNav ? (
          <div className="sf-preview-nav-group">
            <button
              type="button"
              onClick={() => onJumpToPage(safeIdx - 1)}
              disabled={safeIdx <= 0}
              aria-label="Previous page"
              className="sf-preview-nav-btn"
            >
              Prev
            </button>
            <button
              type="button"
              onClick={() => onJumpToPage(safeIdx + 1)}
              disabled={safeIdx >= total - 1}
              aria-label="Next page"
              className="sf-preview-nav-btn"
            >
              Next
            </button>
            {onAdjust && (
              <button type="button" onClick={onAdjust} className="sf-adjust-btn">
                Adjust
              </button>
            )}
          </div>
        ) : (
          onAdjust && (
            <button type="button" onClick={onAdjust} className="sf-adjust-btn">
              Adjust
            </button>
          )
        ))}
    </div>
  );
}
