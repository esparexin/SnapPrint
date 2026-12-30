'use client';

import React from 'react';
import { SearchIcon } from './admin-icons';

export interface AdminSearchInputProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  ariaLabel: string;
  maxLength?: number;
}

export function AdminSearchInput({
  id,
  value,
  onChange,
  placeholder,
  ariaLabel,
  maxLength = 100,
}: AdminSearchInputProps) {
  return (
    <div className="admin-search-wrap">
      <span className="admin-search-icon">
        <SearchIcon size={14} />
      </span>
      <input
        id={id}
        type="search"
        aria-label={ariaLabel}
        placeholder={placeholder}
        maxLength={maxLength}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="sp-control sp-control--compact admin-search-input"
      />
    </div>
  );
}
