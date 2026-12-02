'use client';

import React, { useId } from 'react';
import { DocumentPrintConfig } from '@snapprint/contracts';

interface DocumentCopiesStepperProps {
  config: DocumentPrintConfig;
  isSinglePage: boolean;
  pageCount?: number;
  onUpdate: (updated: DocumentPrintConfig) => void;
}

function getPageSelectionError(value: string, pageCount?: number): string | null {
  const trimmed = value.trim();
  if (!trimmed) return 'Enter "all" or page numbers (e.g. 1-5).';
  if (trimmed.toLowerCase() === 'all') return null;
  const parts = trimmed.split(',').map((p) => p.trim());
  for (const part of parts) {
    if (!part) return 'Remove trailing commas in page range.';
    const m = /^(\d+)(?:-(\d+))?$/.exec(part);
    if (!m) return 'Use numbers or ranges like 1-5, 8.';
    const start = Number(m[1]);
    const end = m[2] ? Number(m[2]) : start;
    if (start < 1 || end < start) return `Invalid range "${part}".`;
    if (pageCount && end > pageCount) return `Page ${end} exceeds ${pageCount} total pages.`;
  }
  return null;
}

export function DocumentCopiesStepper({
  config,
  isSinglePage,
  pageCount,
  onUpdate,
}: DocumentCopiesStepperProps) {
  const pagesInputId = useId();
  const pageError = isSinglePage ? null : getPageSelectionError(config.pageSelection, pageCount);

  return (
    <div className="sf-pages-copies-row">
      <div style={{ minWidth: 0 }}>
        {isSinglePage ? (
          <>
            <span className="sf-field-label">Pages</span>
            <div className="sf-pages-readonly" aria-label="Pages: 1 (Single page)">
              1 (Single page)
            </div>
          </>
        ) : (
          <>
            <label htmlFor={pagesInputId} className="sf-field-label">
              Pages
            </label>
            <input
              id={pagesInputId}
              type="text"
              value={config.pageSelection}
              onChange={(e) => onUpdate({ ...config, pageSelection: e.target.value })}
              placeholder="all or 1-5"
              enterKeyHint="done"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              className="sf-pages-input"
              style={pageError ? { borderColor: '#ef4444' } : undefined}
              aria-invalid={Boolean(pageError)}
              aria-describedby={pageError ? `${pagesInputId}-error` : undefined}
            />
            {pageError && (
              <div id={`${pagesInputId}-error`} role="alert" className="sf-inline-error">
                {pageError}
              </div>
            )}
          </>
        )}
      </div>

      <div style={{ minWidth: 0 }}>
        <div className="sf-field-label">Copies</div>
        <div className="sf-stepper">
          <button
            type="button"
            aria-label="Decrease copies"
            disabled={config.copies <= 1}
            onClick={() => onUpdate({ ...config, copies: Math.max(1, config.copies - 1) })}
            className="sf-stepper-btn"
          >
            −
          </button>
          <span className="sf-stepper-val" aria-live="polite">
            {config.copies}
          </span>
          <button
            type="button"
            aria-label="Increase copies"
            disabled={config.copies >= 100}
            onClick={() => onUpdate({ ...config, copies: Math.min(100, config.copies + 1) })}
            className="sf-stepper-btn"
          >
            +
          </button>
        </div>
      </div>
    </div>
  );
}
