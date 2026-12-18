'use client';

import React from 'react';
import { CustomPaperSizeSummary, PaperSize, PrintScaling } from '@snapprint/contracts';
import { getPaperSizeButtonLabel } from './format-size-label';
import { VisualOptionGroup, VisualOptionItem } from './visual-option-group';

export function PaperSizeOptionGroup({
  availableSizes,
  selectedSize,
  customMap,
  onSelect,
}: {
  availableSizes: readonly PaperSize[];
  selectedSize: PaperSize;
  customMap: Map<string, string>;
  onSelect: (size: PaperSize) => void;
  customPaperSizes?: readonly CustomPaperSizeSummary[];
}) {
  return (
    <div>
      <div className="sf-field-label">Paper Size</div>
      <div role="radiogroup" aria-label="Paper Size" className="sf-segmented-group">
        {availableSizes.map((size) => {
          const active = selectedSize === size;
          const label = getPaperSizeButtonLabel(size, availableSizes.length === 1, customMap);
          return (
            <button
              key={size}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onSelect(size)}
              className={active ? 'sf-seg-btn sf-seg-btn--active' : 'sf-seg-btn'}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function MorePrintOptionsSection({
  scaling,
  allowExactScaling,
  adaptiveMode,
  onChange,
}: {
  scaling: PrintScaling;
  allowExactScaling: boolean;
  adaptiveMode: boolean;
  onChange: (scaling: PrintScaling) => void;
}) {
  const [moreOpen, setMoreOpen] = React.useState(false);
  if (!adaptiveMode) {
    return (
      <DocumentScalingSelect
        value={scaling}
        allowExactScaling={allowExactScaling}
        onChange={onChange}
      />
    );
  }
  return (
    <div>
      <button
        type="button"
        aria-expanded={moreOpen}
        onClick={() => setMoreOpen((prev) => !prev)}
        className="sf-more-options-btn"
      >
        <span>More Print Options</span>
        <span aria-hidden="true">{moreOpen ? '−' : '+'}</span>
      </button>
      {moreOpen && (
        <div className="sf-more-options-body">
          <DocumentScalingSelect
            value={scaling}
            allowExactScaling={allowExactScaling}
            onChange={onChange}
          />
        </div>
      )}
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
  const effectiveValue = allowExactScaling ? value : 'fit_to_page';
  const options: VisualOptionItem<PrintScaling>[] = [
    { value: 'fit_to_page', label: 'Fit to Page' },
    { value: 'shrink_to_fit', label: 'Shrink to Fit', disabled: !allowExactScaling },
    { value: 'actual_size', label: 'Actual Size', disabled: !allowExactScaling },
  ];

  return (
    <VisualOptionGroup
      label="Scaling"
      value={effectiveValue}
      options={options}
      onChange={onChange}
      columns="auto"
    />
  );
}
