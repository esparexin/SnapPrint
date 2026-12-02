'use client';

import React, { useState } from 'react';
import { CustomPaperSize, PaperSize, STANDARD_PAPER_CATALOGUE } from '@snapprint/contracts';
import { PAPER_DIMENSIONS, resolveFormatLabel } from '@snapprint/domain';
import { CustomSizeDraftValues, CustomSizeInlineForm } from './custom-size-inline-form';
import { PaperSizeTile } from './paper-size-tile';
import {
  compactSizeGridStyle,
  customSizeAddToggleStyle,
  getCompactSaveBtnStyle,
} from './printer-compact-styles';

interface PrinterPaperSizePickerProps {
  selectedSizes: PaperSize[];
  customSizes?: CustomPaperSize[];
  onToggleSize: (size: PaperSize) => void;
  onSaveCustomSize?: (values: CustomSizeDraftValues) => void;
  onDeleteCustomSize?: (id: string) => void;
  showSaveButton?: boolean;
  saving?: boolean;
  hasUnsavedChanges?: boolean;
  onSave?: () => void;
}

const SHORT_LABELS: Record<string, string> = {
  A4: 'A4',
  A3: 'A3',
  A5: 'A5',
  A6: 'A6',
  letter: 'Letter',
  legal: 'Legal',
  '4x6': '4×6',
  '5x7': '5×7',
};

export function PrinterPaperSizePicker({
  selectedSizes,
  customSizes = [],
  onToggleSize,
  onSaveCustomSize,
  onDeleteCustomSize,
  showSaveButton = false,
  saving = false,
  hasUnsavedChanges = false,
  onSave,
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
            const label = SHORT_LABELS[size] || (custom ? custom.name : resolveFormatLabel(size));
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
                custom={custom}
                onToggle={onToggleSize}
                onEditCustom={onSaveCustomSize ? setFormTarget : undefined}
                onDeleteCustom={onDeleteCustomSize}
              />
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'stretch', gap: '6px', flexWrap: 'wrap' }}>
          {onSaveCustomSize && (
            <button
              type="button"
              onClick={() => setFormTarget((prev) => (prev === undefined ? null : undefined))}
              aria-expanded={isFormOpen}
              style={customSizeAddToggleStyle(isFormOpen)}
            >
              + Custom Size
            </button>
          )}
          {(showSaveButton || onSave) && (
            <button
              type={onSave ? 'button' : 'submit'}
              onClick={onSave}
              disabled={saving}
              style={getCompactSaveBtnStyle(saving, hasUnsavedChanges)}
            >
              {saving ? 'Saving...' : 'Save'}
            </button>
          )}
        </div>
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
