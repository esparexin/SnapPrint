'use client';

import React from 'react';
import type { ComboboxOption } from './searchable-combobox-helpers';

interface SearchableComboboxMenuProps {
  label: string;
  listboxId: string;
  baseId: string;
  options: ComboboxOption[];
  selectedValue: string;
  activeIndex: number;
  loading: boolean;
  error: string | null;
  emptyMessage: string;
  totalCount?: number;
  hasMore: boolean;
  onHoverIndex: (index: number) => void;
  onSelectIndex: (index: number) => void;
  onLoadMore?: () => void;
}

export function SearchableComboboxMenu({
  label,
  listboxId,
  baseId,
  options,
  selectedValue,
  activeIndex,
  loading,
  error,
  emptyMessage,
  totalCount,
  hasMore,
  onHoverIndex,
  onSelectIndex,
  onLoadMore,
}: SearchableComboboxMenuProps) {
  return (
    <div className="sp-combobox-popover">
      {error && <div className="sp-combobox-status sp-combobox-status--error">{error}</div>}
      <ul id={listboxId} role="listbox" aria-label={label} className="sp-combobox-listbox">
        {loading && options.length === 0 ? (
          <li className="sp-combobox-status">Searching...</li>
        ) : options.length === 0 ? (
          <li className="sp-combobox-status">{emptyMessage}</li>
        ) : (
          options.map((opt, idx) => {
            const selected = opt.value === selectedValue;
            const active = idx === activeIndex;
            return (
              <li
                key={opt.value}
                id={`${baseId}-opt-${idx}`}
                role="option"
                aria-selected={selected}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => onHoverIndex(idx)}
                onClick={() => onSelectIndex(idx)}
                className={`sp-combobox-option${active ? ' sp-combobox-option--active' : ''}${
                  selected ? ' sp-combobox-option--selected' : ''
                }`}
              >
                <span className="sp-combobox-option-label">{opt.label}</span>
                {opt.meta && <span className="sp-combobox-option-meta">{opt.meta}</span>}
              </li>
            );
          })
        )}
      </ul>
      {(totalCount !== undefined || hasMore || loading) && (
        <div className="sp-combobox-footer">
          <span>
            {loading
              ? 'Updating...'
              : totalCount !== undefined
                ? `${options.length} of ${totalCount} matching`
                : `${options.length} shown`}
          </span>
          {hasMore && onLoadMore && (
            <button
              type="button"
              disabled={loading}
              onMouseDown={(e) => e.preventDefault()}
              onClick={onLoadMore}
              className="admin-btn admin-btn--sm admin-btn--secondary"
            >
              Load more
            </button>
          )}
        </div>
      )}
    </div>
  );
}
