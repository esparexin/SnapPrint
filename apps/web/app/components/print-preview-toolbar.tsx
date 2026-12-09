'use client';

import React from 'react';

interface PrintPreviewToolbarProps {
  activeIndex: number;
  selectedPages: readonly number[];
  isPdf: boolean;
  onJumpToPage: (nextIdx: number) => void;
}

export function PrintPreviewToolbar({
  activeIndex,
  selectedPages,
  isPdf,
  onJumpToPage,
}: PrintPreviewToolbarProps) {
  const total = selectedPages.length;
  const sourcePage = selectedPages[activeIndex];
  const showSourceMapping = isPdf && sourcePage !== undefined && sourcePage !== activeIndex + 1;

  return (
    <div className="sf-preview-toolbar">
      <span className="sf-preview-page-indicator" aria-live="polite">
        Page {activeIndex + 1} of {total}
        {showSourceMapping ? ` (Source p.${sourcePage})` : ''}
      </span>
      {isPdf && total > 1 && (
        <div className="sf-preview-nav-group">
          <button
            type="button"
            onClick={() => onJumpToPage(activeIndex - 1)}
            disabled={activeIndex <= 0}
            aria-label="Previous page"
            className="sf-preview-nav-btn"
          >
            Prev
          </button>
          <button
            type="button"
            onClick={() => onJumpToPage(activeIndex + 1)}
            disabled={activeIndex >= total - 1}
            aria-label="Next page"
            className="sf-preview-nav-btn"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
