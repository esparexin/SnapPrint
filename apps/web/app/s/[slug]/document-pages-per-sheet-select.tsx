'use client';

import React from 'react';
import { PagesPerSheet } from '@snapprint/contracts';
import { normalizePagesPerSheet } from '@snapprint/domain';
import { VisualOptionGroup, VisualOptionItem } from './visual-option-group';

function NUpSymbol({ count }: { count: PagesPerSheet }) {
  if (count === 1) {
    return (
      <svg width="20" height="22" viewBox="0 0 20 22" fill="none" aria-hidden="true">
        <rect x="2" y="1.5" width="16" height="19" rx="2" stroke="currentColor" strokeWidth="1.5" />
        <rect x="4.5" y="4" width="11" height="14" rx="1" fill="currentColor" fillOpacity="0.18" />
      </svg>
    );
  }
  if (count === 2) {
    return (
      <svg width="22" height="18" viewBox="0 0 22 18" fill="none" aria-hidden="true">
        <rect x="1.5" y="2" width="19" height="14" rx="2" stroke="currentColor" strokeWidth="1.5" />
        <rect x="3.5" y="4" width="6.5" height="10" rx="1" fill="currentColor" fillOpacity="0.22" />
        <rect x="12" y="4" width="6.5" height="10" rx="1" fill="currentColor" fillOpacity="0.22" />
      </svg>
    );
  }
  return (
    <svg width="20" height="22" viewBox="0 0 20 22" fill="none" aria-hidden="true">
      <rect x="2" y="1.5" width="16" height="19" rx="2" stroke="currentColor" strokeWidth="1.5" />
      <rect x="4" y="3.5" width="5" height="6.5" rx="0.8" fill="currentColor" fillOpacity="0.22" />
      <rect x="11" y="3.5" width="5" height="6.5" rx="0.8" fill="currentColor" fillOpacity="0.22" />
      <rect x="4" y="12" width="5" height="6.5" rx="0.8" fill="currentColor" fillOpacity="0.22" />
      {count === 4 ? (
        <rect
          x="11"
          y="12"
          width="5"
          height="6.5"
          rx="0.8"
          fill="currentColor"
          fillOpacity="0.22"
        />
      ) : (
        <rect
          x="11"
          y="12"
          width="5"
          height="6.5"
          rx="0.8"
          stroke="currentColor"
          strokeWidth="1"
          strokeDasharray="1.5 1.5"
          opacity="0.45"
        />
      )}
    </svg>
  );
}

const NUP_VALUES: readonly PagesPerSheet[] = [1, 2, 3, 4];

interface DocumentPagesPerSheetSelectProps {
  value?: PagesPerSheet;
  disabled?: boolean;
  onChange: (value: PagesPerSheet) => void;
}

export function DocumentPagesPerSheetSelect({
  value,
  disabled = false,
  onChange,
}: DocumentPagesPerSheetSelectProps) {
  const normalized = normalizePagesPerSheet(value);
  const options: VisualOptionItem<'1' | '2' | '3' | '4'>[] = NUP_VALUES.map((n) => ({
    value: String(n) as '1' | '2' | '3' | '4',
    label: String(n),
    icon: <NUpSymbol count={n} />,
  }));

  return (
    <VisualOptionGroup
      label="Pages per sheet"
      value={String(normalized) as '1' | '2' | '3' | '4'}
      options={options}
      columns={4}
      layout="tile"
      disabled={disabled}
      onChange={(next) => onChange(Number(next) as PagesPerSheet)}
    />
  );
}
