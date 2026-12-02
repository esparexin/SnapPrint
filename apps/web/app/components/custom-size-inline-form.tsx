'use client';

import React, { useId, useState } from 'react';
import { CustomPaperUnit } from '@snapprint/contracts';
import type { CustomSizeDraftValues } from '../../src/printer-custom-size-sync';
import { ControlledNumericInput } from './controlled-numeric-input';
import {
  inlineCustomBoxStyle,
  inlineCustomBtnStyle,
  inlineCustomFieldStyle,
} from './printer-custom-size-styles';
import { cpsLabelStyle } from './printer-config-styles';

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
  const nameId = `${idPrefix}-name`;
  const wId = `${idPrefix}-w`;
  const hId = `${idPrefix}-h`;
  const unitId = `${idPrefix}-unit`;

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
        <div role="alert" style={{ fontSize: '0.75rem', color: '#b91c1c', marginBottom: '6px' }}>
          {error}
        </div>
      )}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'flex-end' }}>
        <div style={{ flex: '1 1 150px', minWidth: '140px' }}>
          <label htmlFor={nameId} style={cpsLabelStyle}>
            Format Name
          </label>
          <input
            id={nameId}
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="12×18 Poster"
            style={inlineCustomFieldStyle}
          />
        </div>
        <div style={{ width: '74px' }}>
          <label htmlFor={wId} style={cpsLabelStyle}>
            Width
          </label>
          <ControlledNumericInput
            id={wId}
            allowDecimals
            min={0.1}
            value={width}
            onChange={(v) => setWidth(String(v))}
            placeholder="12"
            style={inlineCustomFieldStyle}
          />
        </div>
        <div style={{ width: '74px' }}>
          <label htmlFor={hId} style={cpsLabelStyle}>
            Height
          </label>
          <ControlledNumericInput
            id={hId}
            allowDecimals
            min={0.1}
            value={height}
            onChange={(v) => setHeight(String(v))}
            placeholder="18"
            style={inlineCustomFieldStyle}
          />
        </div>
        <div style={{ width: '126px' }}>
          <label htmlFor={unitId} style={cpsLabelStyle}>
            Unit
          </label>
          <select
            id={unitId}
            value={unit}
            onChange={(e) => setUnit(e.target.value as CustomPaperUnit)}
            style={inlineCustomFieldStyle}
          >
            <option value="in">Inches</option>
            <option value="mm">Millimetres</option>
            <option value="cm">Centimetres</option>
          </select>
        </div>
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
