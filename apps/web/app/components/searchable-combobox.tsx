'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import {
  type ComboboxOption,
  handleComboboxKeyEvent,
  type SearchableComboboxProps,
} from './searchable-combobox-helpers';
import { SearchableComboboxMenu } from './searchable-combobox-menu';

export type { ComboboxOption, SearchableComboboxProps };

export function SearchableCombobox(props: SearchableComboboxProps) {
  const {
    id: providedId,
    label,
    options,
    value,
    selectedOption,
    searchValue,
    onSearchChange,
  } = props;
  const {
    onSelect,
    placeholder = 'Search...',
    loading = false,
    error = null,
    emptyMessage = 'No matching options found.',
    totalCount,
    hasMore = false,
    onLoadMore,
    disabled = false,
  } = props;
  const autoId = useId();
  const baseId = providedId ?? autoId;
  const listboxId = `${baseId}-listbox`;
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const selectedLabel =
    selectedOption?.label ?? options.find((o) => o.value === value)?.label ?? '';

  useEffect(() => setActiveIndex(0), [options.length, searchValue]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: Event) =>
      !containerRef.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    return () => (
      document.removeEventListener('mousedown', onDown),
      document.removeEventListener('touchstart', onDown)
    );
  }, [open]);

  const selectAt = (index: number) => {
    const opt = options[index];
    if (!opt) return;
    onSelect(opt.value);
    setOpen(false);
    onSearchChange('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) =>
    handleComboboxKeyEvent(e, {
      open,
      searchValue,
      activeIndex,
      length: options.length,
      setOpen,
      onSearchChange,
      setActiveIndex,
      onSelect: selectAt,
    });

  return (
    <div ref={containerRef} className="sp-combobox sp-field">
      <label htmlFor={baseId} className="sp-field-label">
        {label}
      </label>
      <div className="sp-combobox-control">
        <input
          ref={inputRef}
          id={baseId}
          type="text"
          role="combobox"
          disabled={disabled}
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={
            open && options[activeIndex] ? `${baseId}-opt-${activeIndex}` : undefined
          }
          value={open ? searchValue : selectedLabel}
          placeholder={open ? placeholder : selectedLabel || placeholder}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(e) => (!open && setOpen(true), onSearchChange(e.target.value))}
          onKeyDown={handleKeyDown}
          className="sp-control sp-control--compact sp-combobox-input"
        />
        {open && searchValue ? (
          <button
            type="button"
            aria-label={`Clear ${label} search`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => (onSearchChange(''), inputRef.current?.focus())}
            className="sp-combobox-clear"
          >
            ×
          </button>
        ) : (
          <span className="sp-combobox-chevron" aria-hidden="true">
            ▾
          </span>
        )}
      </div>
      {open && (
        <SearchableComboboxMenu
          {...{
            label,
            listboxId,
            baseId,
            options,
            activeIndex,
            loading,
            error,
            emptyMessage,
            totalCount,
            hasMore,
            onLoadMore,
          }}
          selectedValue={value}
          onHoverIndex={setActiveIndex}
          onSelectIndex={selectAt}
        />
      )}
    </div>
  );
}
