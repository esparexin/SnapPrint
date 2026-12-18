'use client';

import React from 'react';
import { PrintOrientation } from '@snapprint/contracts';
import { VisualOptionGroup, VisualOptionItem } from './visual-option-group';

function PortraitPaperSymbol() {
  return (
    <svg
      width="18"
      height="22"
      viewBox="0 0 18 22"
      fill="none"
      aria-hidden="true"
      data-orientation-symbol="portrait"
    >
      <rect x="1.5" y="1" width="15" height="20" rx="2" stroke="currentColor" strokeWidth="1.6" />
      <line
        x1="4.5"
        y1="6"
        x2="13.5"
        y2="6"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <line
        x1="4.5"
        y1="10"
        x2="13.5"
        y2="10"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <line
        x1="4.5"
        y1="14"
        x2="10.5"
        y2="14"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function LandscapePaperSymbol() {
  return (
    <svg
      width="22"
      height="18"
      viewBox="0 0 22 18"
      fill="none"
      aria-hidden="true"
      data-orientation-symbol="landscape"
    >
      <rect x="1" y="1.5" width="20" height="15" rx="2" stroke="currentColor" strokeWidth="1.6" />
      <line
        x1="4.5"
        y1="6"
        x2="17.5"
        y2="6"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <line
        x1="4.5"
        y1="9.5"
        x2="17.5"
        y2="9.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <line
        x1="4.5"
        y1="13"
        x2="13"
        y2="13"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function AutoOrientationSymbol() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      data-orientation-symbol="auto"
    >
      <rect x="2" y="3" width="10" height="13" rx="1.5" stroke="currentColor" strokeWidth="1.5" />
      <rect
        x="7"
        y="7"
        width="11"
        height="9"
        rx="1.5"
        fill="var(--color-bg, #ffffff)"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </svg>
  );
}

interface DocumentOrientationSelectProps {
  value: PrintOrientation;
  photoEditor?: boolean;
  disabled?: boolean;
  onChange: (orientation: PrintOrientation) => void;
}

export function DocumentOrientationSelect({
  value,
  onChange,
  photoEditor = false,
  disabled = false,
}: DocumentOrientationSelectProps) {
  const label = photoEditor ? 'Print orientation' : 'Orientation';
  const options: VisualOptionItem<PrintOrientation>[] = [
    { value: 'portrait', label: 'Portrait', icon: <PortraitPaperSymbol /> },
    { value: 'landscape', label: 'Landscape', icon: <LandscapePaperSymbol /> },
    ...(!photoEditor
      ? [{ value: 'auto' as const, label: 'Auto', icon: <AutoOrientationSymbol /> }]
      : []),
  ];

  return (
    <VisualOptionGroup
      label={label}
      value={value}
      options={options}
      onChange={onChange}
      disabled={disabled}
      columns={photoEditor ? 2 : 3}
      layout="tile"
    />
  );
}
