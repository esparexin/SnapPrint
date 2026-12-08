'use client';

import React, { useState } from 'react';
import { CustomPaperSize, PaperSize, STANDARD_PAPER_CATALOGUE } from '@snapprint/contracts';
import { PAPER_DIMENSIONS, resolveCompactPaperSizeLabel } from '@snapprint/domain';
import { CustomSizeDraftValues, CustomSizeInlineForm } from './custom-size-inline-form';
import { PaperSizeTile } from './paper-size-tile';
import { compactSizeGridStyle, customSizeAddToggleStyle } from './printer-compact-styles';

interface PrinterPaperSizePickerProps {
  selectedSizes: PaperSize[];
  activeSize?: PaperSize;
  customSizes?: CustomPaperSize[];
  onToggleSize: (size: PaperSize) => void;
  onSelectSize?: (size: PaperSize) => void;
  onSaveCustomSize?: (values: CustomSizeDraftValues) => void;
  onDeleteCustomSize?: (id: string) => void;
}

export function PrinterPaperSizePicker({
  selectedSizes,
  activeSize,
  customSizes = [],
  onToggleSize,
  onSelectSize,
  onSaveCustomSize,
  onDeleteCustomSize,
}: PrinterPaperSizePickerProps) {
  const [formTarget, setFormTarget] = useState<CustomSizeDraftValues | null | undefined>(undefined);
  const standardIds = STANDARD_PAPER_CATALOGUE.map((s) => s.id as PaperSize);
  const allAvailable = Array.from(
    new Set([...standardIds, ...customSizes.map((c) => c.id as PaperSize)])
  );
  const isFormOpen = formTarget !== undefined;

  return (
    <div style={{ marginTop: '8px' }}>
      <div
        style={{ fontSize: '0.8125rem', fontWeight: 600, color: '#1e293b', marginBottom: '6px' }}
      >
        Supported Paper Sizes for This Printer
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'stretch', gap: '8px' }}>
        <div style={compactSizeGridStyle}>
          {allAvailable.map((size) => {
            const custom = customSizes.find((c) => c.id === size);
            const label = resolveCompactPaperSizeLabel(size, customSizes);
            const dimensions = custom
              ? `${custom.width} × ${custom.height} ${custom.unit}`
              : PAPER_DIMENSIONS[size]
                ? `${PAPER_DIMENSIONS[size].widthMm} × ${PAPER_DIMENSIONS[size].heightMm} mm`
                : '';

            return (
              <PaperSizeTile
                key={size}
                size={size}
                label={label}
                dimensions={dimensions}
                isSelected={selectedSizes.includes(size)}
                isActive={selectedSizes.includes(size) && activeSize === size}
                custom={custom}
                onToggle={onToggleSize}
                onSelectActive={onSelectSize}
                onEditCustom={onSaveCustomSize ? setFormTarget : undefined}
                onDeleteCustom={onDeleteCustomSize}
              />
            );
          })}
        </div>

        {onSaveCustomSize && (
          <div style={{ display: 'flex', alignItems: 'stretch', gap: '6px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => setFormTarget((prev) => (prev === undefined ? null : undefined))}
              aria-expanded={isFormOpen}
              style={customSizeAddToggleStyle(isFormOpen)}
            >
              + Custom Size
            </button>
          </div>
        )}
      </div>

      {isFormOpen && onSaveCustomSize && (
        <CustomSizeInlineForm
          key={formTarget?.id ?? 'new'}
          initialValue={formTarget}
          onCancel={() => setFormTarget(undefined)}
          onSubmit={(vals) => {
            onSaveCustomSize(vals);
            setFormTarget(undefined);
          }}
        />
      )}
    </div>
  );
}
