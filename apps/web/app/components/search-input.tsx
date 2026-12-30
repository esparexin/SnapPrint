'use client';

import React from 'react';

export interface SearchInputProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  ariaLabel: string;
  maxLength?: number;
  className?: string;
}

export function SearchInput({
  id,
  value,
  onChange,
  placeholder,
  ariaLabel,
  maxLength = 100,
  className,
}: SearchInputProps) {
  return (
    <div className={className ? `sp-search-wrap ${className}` : 'sp-search-wrap'}>
      <span className="sp-search-icon" aria-hidden="true">
        <svg
          width={14}
          height={14}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
        </svg>
      </span>
      <input
        id={id}
        type="search"
        aria-label={ariaLabel}
        placeholder={placeholder}
        maxLength={maxLength}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="sp-control sp-control--compact sp-search-input"
      />
    </div>
  );
}
