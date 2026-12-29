'use client';

import React, { useState } from 'react';
import { NumericInputField, SelectField, TextInputField } from '../components/form';
import { adminBtnPrimary, adminGridStyle } from './admin-printer-styles';

interface AdminCustomSizeFormProps {
  printerId: string;
  saving: boolean;
  onCreateCustomSize: (payload: {
    name: string;
    width: number;
    height: number;
    unit: 'mm' | 'in';
  }) => Promise<void>;
}

export function AdminCustomSizeForm({
  printerId,
  saving,
  onCreateCustomSize,
}: AdminCustomSizeFormProps) {
  const [name, setName] = useState('');
  const [width, setWidth] = useState('');
  const [height, setHeight] = useState('');
  const [unit, setUnit] = useState<'in' | 'mm'>('in');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const w = parseFloat(width);
    const h = parseFloat(height);
    if (!name.trim()) return setError('Enter a custom size name.');
    if (Number.isNaN(w) || Number.isNaN(h) || w <= 0 || w > 2000 || h <= 0 || h > 2000) {
      return setError('Width and height must be positive numbers up to 2000.');
    }
    setError(null);
    await onCreateCustomSize({ name: name.trim(), width: w, height: h, unit });
    setName('');
    setWidth('');
    setHeight('');
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      style={{
        backgroundColor: '#f8fafc',
        padding: '10px',
        borderRadius: '8px',
        border: '1px solid #e2e8f0',
      }}
    >
      {error && (
        <div role="alert" className="sp-alert sp-alert--error" style={{ marginBottom: '8px' }}>
          {error}
        </div>
      )}
      <div style={{ ...adminGridStyle(110), alignItems: 'end' }}>
        <TextInputField
          id={`cps-name-${printerId}`}
          type="text"
          label="Custom Name"
          compact
          maxLength={64}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="12x18 Poster"
          required
        />
        <NumericInputField
          id={`cps-w-${printerId}`}
          label="Width"
          compact
          allowDecimals
          min={0.1}
          max={2000}
          value={width}
          onChange={(v) => setWidth(String(v))}
          placeholder="12"
          required
        />
        <NumericInputField
          id={`cps-h-${printerId}`}
          label="Height"
          compact
          allowDecimals
          min={0.1}
          max={2000}
          value={height}
          onChange={(v) => setHeight(String(v))}
          placeholder="18"
          required
        />
        <SelectField
          id={`cps-u-${printerId}`}
          label="Unit"
          compact
          value={unit}
          onChange={(e) => setUnit(e.target.value as 'in' | 'mm')}
        >
          <option value="in">Inches (in)</option>
          <option value="mm">Millimeters (mm)</option>
        </SelectField>
        <button type="submit" disabled={saving} style={adminBtnPrimary(saving)}>
          {saving ? 'Adding...' : 'Add Custom Size'}
        </button>
      </div>
    </form>
  );
}
