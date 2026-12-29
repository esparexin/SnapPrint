'use client';

import React from 'react';
import { CustomPaperUnit } from '@snapprint/contracts';
import { NumericInputField, SelectField } from './form';

interface StudioQrCustomSizeFieldsProps {
  widthInput: string;
  heightInput: string;
  unit: CustomPaperUnit;
  onWidthChange: (val: string) => void;
  onHeightChange: (val: string) => void;
  onUnitChange: (unit: CustomPaperUnit) => void;
}

export function StudioQrCustomSizeFields({
  widthInput,
  heightInput,
  unit,
  onWidthChange,
  onHeightChange,
  onUnitChange,
}: StudioQrCustomSizeFieldsProps) {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(96px, 1fr))',
        gap: '8px',
        padding: '10px',
        backgroundColor: '#f8fafc',
        border: '1px solid #e2e8f0',
        borderRadius: '8px',
      }}
    >
      <NumericInputField
        id="qr-poster-custom-width"
        label="Width"
        allowDecimals
        min={1}
        value={widthInput}
        onChange={(v) => onWidthChange(String(v))}
        placeholder="210"
      />
      <NumericInputField
        id="qr-poster-custom-height"
        label="Height"
        allowDecimals
        min={1}
        value={heightInput}
        onChange={(v) => onHeightChange(String(v))}
        placeholder="297"
      />
      <SelectField
        id="qr-poster-custom-unit"
        label="Unit"
        value={unit}
        onChange={(e) => onUnitChange(e.target.value as CustomPaperUnit)}
      >
        <option value="mm">mm</option>
        <option value="cm">cm</option>
        <option value="in">in</option>
      </SelectField>
    </div>
  );
}
