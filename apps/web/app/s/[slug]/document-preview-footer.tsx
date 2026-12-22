'use client';

import React, { useId, useState } from 'react';
import { DocumentPrintConfig } from '@snapprint/contracts';
import { validateExplicitPageRange } from '@snapprint/domain';
import { resolveSelectedPageNumbers } from '../../../src/print-preview-helpers';
import * as wfHelpers from './document-print-workflow-helpers';

interface DocumentPreviewFooterProps {
  config: DocumentPrintConfig;
  pageCount?: number;
  activeIndex?: number;
  selectedPages?: readonly number[];
  isPdf?: boolean;
  onJumpToPage?: (nextIdx: number) => void;
  onAdjust?: () => void;
  onUpdateConfig?: (updated: DocumentPrintConfig) => void;
}

export function DocumentPreviewFooter(props: DocumentPreviewFooterProps) {
  const { config, pageCount, activeIndex = 0, selectedPages, isPdf } = props;
  const { onJumpToPage, onAdjust, onUpdateConfig } = props;
  const pagesInputId = useId();
  const canEditPdfPages = Boolean(isPdf && (pageCount ?? 1) > 1 && onUpdateConfig);
  const [editingPages, setEditingPages] = useState(
    Boolean(canEditPdfPages && !config.pageSelection.trim())
  );
  const [draftPages, setDraftPages] = useState(() =>
    wfHelpers.formatPageSelectionDisplay(config.pageSelection)
  );
  const [draftError, setDraftError] = useState<string | null>(null);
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
  const primaryAction = canEditPdfPages ? (
    <button
      type="button"
      onClick={() => {
        setDraftPages(wfHelpers.formatPageSelectionDisplay(config.pageSelection));
        setDraftError(null);
        setEditingPages((v) => !v);
      }}
      className="sf-adjust-btn"
    >
      Pages
    </button>
  ) : !isPdf && onAdjust ? (
    <button type="button" onClick={onAdjust} className="sf-adjust-btn">
      Edit Image
    </button>
  ) : null;

  const handleConfirmPages = (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateExplicitPageRange(draftPages, pageCount);
    if (!check.valid) {
      setDraftError(check.error ?? 'Select the pages you want to print.');
      return;
    }
    onUpdateConfig?.({
      ...config,
      pageSelection: wfHelpers.normalizePageSelectionInput(draftPages.trim()),
    });
    setDraftError(null);
    setEditingPages(false);
  };

  return (
    <div className="sf-preview-footer">
      <span className="sf-preview-page-indicator" aria-live="polite">
        Page {safeIdx + 1} of {total}
        {showSource ? ` (Source p.${sourcePage})` : ''} · Copies: {config.copies}
      </span>
      {(showNav || primaryAction) &&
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
            {primaryAction}
          </div>
        ) : (
          primaryAction
        ))}
      {canEditPdfPages && editingPages && (
        <form onSubmit={handleConfirmPages} className="sf-preview-pages-form" noValidate>
          <div className="sf-preview-pages-row">
            <label htmlFor={pagesInputId} className="sr-only">
              Pages to print
            </label>
            <input
              id={pagesInputId}
              type="text"
              value={draftPages}
              onChange={(e) => {
                setDraftPages(e.target.value);
                if (draftError) setDraftError(null);
              }}
              placeholder="All, 1, 1-5, 1,3,5"
              enterKeyHint="done"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              className="sf-pages-input sf-preview-pages-input"
              aria-invalid={Boolean(draftError)}
              aria-describedby={draftError ? `${pagesInputId}-error` : `${pagesInputId}-hint`}
            />
            <button type="submit" className="sf-adjust-btn--primary">
              Confirm
            </button>
          </div>
          {draftError ? (
            <div id={`${pagesInputId}-error`} role="alert" className="sf-inline-error">
              {draftError}
            </div>
          ) : (
            <div id={`${pagesInputId}-hint`} className="sf-pages-hint">
              Select the pages you want to print.
            </div>
          )}
        </form>
      )}
    </div>
  );
}
