'use client';

import React, { useId } from 'react';
import { PrintOrientation, PrintScaling } from '@snapprint/contracts';
import { SELECT_STYLE } from './document-options-helpers';

export function DocumentOrientationSelect({
  value,
  onChange,
  photoEditor = false,
  disabled,
}: {
  value: PrintOrientation;
  photoEditor?: boolean;
  disabled?: boolean;
  onChange: (orientation: PrintOrientation) => void;
}) {
  const orientationId = useId();
  const label = photoEditor ? 'Print orientation' : 'Orientation';
  return (
    <div>
      <label htmlFor={orientationId} className="sf-field-label">
        {label}
      </label>
      <select
        id={orientationId}
        aria-label={label}
        disabled={disabled}
        className="sf-select-control"
        value={value}
        onChange={(e) => onChange(e.target.value as PrintOrientation)}
        style={SELECT_STYLE}
      >
        <option value="portrait">Portrait</option>
        <option value="landscape">Landscape</option>
        {!photoEditor && <option value="auto">Auto</option>}
      </select>
    </div>
  );
}

export function DocumentScalingSelect({
  value,
  allowExactScaling,
  onChange,
}: {
  value: PrintScaling;
  allowExactScaling: boolean;
  onChange: (scaling: PrintScaling) => void;
}) {
  const scalingId = useId();
  const effectiveValue = allowExactScaling ? value : 'fit_to_page';
  return (
    <div>
      <label htmlFor={scalingId} className="sf-field-label">
        Scaling
      </label>
      <select
        id={scalingId}
        aria-label="Scaling"
        className="sf-select-control"
        value={effectiveValue}
        onChange={(e) => onChange(e.target.value as PrintScaling)}
        style={SELECT_STYLE}
      >
        <option value="fit_to_page">Fit to Page</option>
        <option value="shrink_to_fit" disabled={!allowExactScaling}>
          Shrink to Fit
        </option>
        <option value="actual_size" disabled={!allowExactScaling}>
          Actual Size
        </option>
      </select>
    </div>
  );
}
