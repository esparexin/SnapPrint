'use client';

import React from 'react';
import { CustomPaperUnit } from '@snapprint/contracts';
import { ControlledNumericInput } from './controlled-numeric-input';

interface StudioQrCustomSizeFieldsProps {
  widthInput: string;
  heightInput: string;
  unit: CustomPaperUnit;
  onWidthChange: (val: string) => void;
  onHeightChange: (val: string) => void;
  onUnitChange: (unit: CustomPaperUnit) => void;
}

const fieldStyle: React.CSSProperties = {
  width: '100%',
  minHeight: '44px',
  padding: '8px 10px',
  borderRadius: '6px',
  border: '1px solid #cbd5e1',
  backgroundColor: '#ffffff',
  color: '#0f172a',
  fontSize: '16px',
  boxSizing: 'border-box',
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '12px',
  fontWeight: 600,
  color: '#334155',
  marginBottom: '4px',
};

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
      <div>
        <label htmlFor="qr-poster-custom-width" style={labelStyle}>
          Width
        </label>
        <ControlledNumericInput
          id="qr-poster-custom-width"
          allowDecimals
          min={1}
          value={widthInput}
          onChange={(v) => onWidthChange(String(v))}
          placeholder="210"
          style={fieldStyle}
        />
      </div>
      <div>
        <label htmlFor="qr-poster-custom-height" style={labelStyle}>
          Height
        </label>
        <ControlledNumericInput
          id="qr-poster-custom-height"
          allowDecimals
          min={1}
          value={heightInput}
          onChange={(v) => onHeightChange(String(v))}
          placeholder="297"
          style={fieldStyle}
        />
      </div>
      <div>
        <label htmlFor="qr-poster-custom-unit" style={labelStyle}>
          Unit
        </label>
        <select
          id="qr-poster-custom-unit"
          value={unit}
          onChange={(e) => onUnitChange(e.target.value as CustomPaperUnit)}
          style={fieldStyle}
        >
          <option value="mm">mm</option>
          <option value="cm">cm</option>
          <option value="in">in</option>
        </select>
      </div>
    </div>
  );
}
