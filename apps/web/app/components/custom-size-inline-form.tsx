'use client';

import React, { useId, useState } from 'react';
import { CustomPaperUnit } from '@snapprint/contracts';
import type { CustomSizeDraftValues } from '../../src/printer-custom-size-sync';
import { NumericInputField, SelectField, TextInputField } from './form';
import { inlineCustomBoxStyle, inlineCustomBtnStyle } from './printer-custom-size-styles';

export type { CustomSizeDraftValues };

interface CustomSizeInlineFormProps {
  initialValue?: CustomSizeDraftValues | null;
  onCancel: () => void;
  onSubmit: (values: CustomSizeDraftValues) => void;
}

export function CustomSizeInlineForm({
  initialValue,
  onCancel,
  onSubmit,
}: CustomSizeInlineFormProps) {
  const idPrefix = useId();
  const [name, setName] = useState(initialValue?.name ?? '');
  const [width, setWidth] = useState(initialValue ? String(initialValue.width) : '');
  const [height, setHeight] = useState(initialValue ? String(initialValue.height) : '');
  const [unit, setUnit] = useState<CustomPaperUnit>(initialValue?.unit ?? 'in');
  const [error, setError] = useState<string | null>(null);
  const isEdit = Boolean(initialValue?.id);

  const handleApply = () => {
    const trimmed = name.trim();
    const w = parseFloat(width);
    const h = parseFloat(height);
    if (!trimmed) return setError('Enter a format name.');
    if (!Number.isFinite(w) || w <= 0 || w > 2000 || !Number.isFinite(h) || h <= 0 || h > 2000) {
      return setError('Width and height must be positive numbers up to 2000.');
    }
    setError(null);
    onSubmit({ id: initialValue?.id, name: trimmed, width: w, height: h, unit });
  };

  return (
    <div style={inlineCustomBoxStyle}>
      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0f172a', marginBottom: '6px' }}>
        {isEdit ? 'Edit Custom Paper Size' : 'Custom Paper Size'}
      </div>
      {error && (
        <div role="alert" className="sp-alert sp-alert--error" style={{ marginBottom: '8px' }}>
          {error}
        </div>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'flex-end' }}>
        <TextInputField
          id={`${idPrefix}-name`}
          type="text"
          label="Format Name"
          compact
          maxLength={64}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="12×18 Poster"
          wrapperStyle={{ flex: '1 1 150px', minWidth: '140px' }}
        />
        <NumericInputField
          id={`${idPrefix}-w`}
          label="Width"
          compact
          allowDecimals
          min={0.1}
          max={2000}
          value={width}
          onChange={(v) => setWidth(String(v))}
          placeholder="12"
          wrapperStyle={{ width: '82px' }}
        />
        <NumericInputField
          id={`${idPrefix}-h`}
          label="Height"
          compact
          allowDecimals
          min={0.1}
          max={2000}
          value={height}
          onChange={(v) => setHeight(String(v))}
          placeholder="18"
          wrapperStyle={{ width: '82px' }}
        />
        <SelectField
          id={`${idPrefix}-unit`}
          label="Unit"
          compact
          value={unit}
          onChange={(e) => setUnit(e.target.value as CustomPaperUnit)}
          wrapperStyle={{ width: '132px' }}
        >
          <option value="in">Inches</option>
          <option value="mm">Millimetres</option>
          <option value="cm">Centimetres</option>
        </SelectField>
        <div style={{ display: 'flex', gap: '6px' }}>
          <button type="button" onClick={onCancel} style={inlineCustomBtnStyle(false)}>
            Cancel
          </button>
          <button type="button" onClick={handleApply} style={inlineCustomBtnStyle(true)}>
            {isEdit ? 'Save Size' : 'Add Size'}
          </button>
        </div>
      </div>
    </div>
  );
}
