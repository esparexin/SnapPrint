'use client';

import React, { useState } from 'react';
import { ControlledNumericInput } from '../components/controlled-numeric-input';
import {
  adminBtnPrimary,
  adminGridStyle,
  adminPrinterInputStyle,
  adminPrinterLabelStyle,
} from './admin-printer-styles';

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const w = parseFloat(width);
    const h = parseFloat(height);
    if (!name.trim() || Number.isNaN(w) || Number.isNaN(h) || w <= 0 || h <= 0) return;
    await onCreateCustomSize({ name: name.trim(), width: w, height: h, unit });
    setName('');
    setWidth('');
    setHeight('');
  };

  return (
    <form
      onSubmit={handleSubmit}
      style={{
        ...adminGridStyle(110),
        alignItems: 'end',
        backgroundColor: '#f8fafc',
        padding: '10px',
        borderRadius: '8px',
        border: '1px solid #e2e8f0',
      }}
    >
      <div>
        <label htmlFor={`cps-name-${printerId}`} style={adminPrinterLabelStyle}>
          Custom Name
        </label>
        <input
          id={`cps-name-${printerId}`}
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="12x18 Poster"
          style={adminPrinterInputStyle}
          required
        />
      </div>
      <div>
        <label htmlFor={`cps-w-${printerId}`} style={adminPrinterLabelStyle}>
          Width
        </label>
        <ControlledNumericInput
          id={`cps-w-${printerId}`}
          allowDecimals
          min={0.1}
          value={width}
          onChange={(v) => setWidth(String(v))}
          placeholder="12"
          style={adminPrinterInputStyle}
          required
        />
      </div>
      <div>
        <label htmlFor={`cps-h-${printerId}`} style={adminPrinterLabelStyle}>
          Height
        </label>
        <ControlledNumericInput
          id={`cps-h-${printerId}`}
          allowDecimals
          min={0.1}
          value={height}
          onChange={(v) => setHeight(String(v))}
          placeholder="18"
          style={adminPrinterInputStyle}
          required
        />
      </div>
      <div>
        <label htmlFor={`cps-u-${printerId}`} style={adminPrinterLabelStyle}>
          Unit
        </label>
        <select
          id={`cps-u-${printerId}`}
          value={unit}
          onChange={(e) => setUnit(e.target.value as 'in' | 'mm')}
          style={adminPrinterInputStyle}
        >
          <option value="in">Inches (in)</option>
          <option value="mm">Millimeters (mm)</option>
        </select>
      </div>
      <button type="submit" disabled={saving} style={adminBtnPrimary(saving)}>
        {saving ? 'Adding...' : 'Add Custom Size'}
      </button>
    </form>
  );
}
