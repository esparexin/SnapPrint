'use client';

import React from 'react';
import { PrintScaling } from '@snapprint/contracts';
import { VisualOptionGroup, VisualOptionItem } from './visual-option-group';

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
