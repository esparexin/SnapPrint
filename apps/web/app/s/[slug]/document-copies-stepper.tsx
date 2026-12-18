'use client';

import React, { useId } from 'react';
import { DocumentPrintConfig } from '@snapprint/contracts';
import { validateExplicitPageRange } from '@snapprint/domain';

interface DocumentCopiesStepperProps {
  config: DocumentPrintConfig;
  isSinglePage: boolean;
  pageCount?: number;
  hideSinglePageField?: boolean;
  onUpdate: (updated: DocumentPrintConfig) => void;
}

export function DocumentCopiesStepper({
  config,
  isSinglePage,
  pageCount,
  hideSinglePageField = false,
  onUpdate,
}: DocumentCopiesStepperProps) {
  const pagesInputId = useId();
  const validation = isSinglePage
    ? null
    : validateExplicitPageRange(config.pageSelection, pageCount);
  const isEmptyUnconfirmed = Boolean(validation && validation.isEmpty);
  const pageError =
    validation && !validation.valid && !validation.isEmpty ? (validation.error ?? null) : null;

  const showPagesColumn = !(hideSinglePageField && isSinglePage);

  return (
    <div className={showPagesColumn ? 'sf-pages-copies-row' : 'sf-copies-only-row'}>
      {showPagesColumn && (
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
                onFocus={(e) =>
                  e.currentTarget.scrollIntoView?.({ behavior: 'smooth', block: 'center' })
                }
                placeholder="all, 1, 1-5, 1,3,5"
                enterKeyHint="done"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className="sf-pages-input"
                style={pageError ? { borderColor: '#ef4444' } : undefined}
                aria-invalid={Boolean(pageError)}
                aria-describedby={
                  pageError
                    ? `${pagesInputId}-error`
                    : isEmptyUnconfirmed
                      ? `${pagesInputId}-hint`
                      : undefined
                }
              />
              {isEmptyUnconfirmed && (
                <div id={`${pagesInputId}-hint`} className="sf-pages-hint">
                  Select the pages you want to print.
                </div>
              )}
              {pageError && (
                <div id={`${pagesInputId}-error`} role="alert" className="sf-inline-error">
                  {pageError}
                </div>
              )}
            </>
          )}
        </div>
      )}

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
