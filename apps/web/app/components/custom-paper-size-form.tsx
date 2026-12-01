'use client';

import React, { useState } from 'react';
import { StudioPrinter } from '../../src/printer-client';
import { createCustomPaperSize } from '../../src/printer-capability-client';
import { ControlledNumericInput } from './controlled-numeric-input';
import { cpsFormStyle, cpsInputStyle as inputStyle, cpsLabelStyle } from './printer-config-styles';

interface CustomPaperSizeFormProps {
  studioId: string;
  printers: StudioPrinter[];
  onSuccess: () => void;
}

export function CustomPaperSizeForm({ studioId, printers, onSuccess }: CustomPaperSizeFormProps) {
  const [name, setName] = useState('');
  const [width, setWidth] = useState('');
  const [height, setHeight] = useState('');
  const [unit, setUnit] = useState<'in' | 'mm'>('in');
  const [printerId, setPrinterId] = useState(printers[0]?.id || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !width || !height || !printerId) return;
    setSubmitting(true);
    setError(null);
    try {
      await createCustomPaperSize(studioId, {
        name: name.trim(),
        printerId,
        width: parseFloat(width),
        height: parseFloat(height),
        unit,
      });
      setName('');
      setWidth('');
      setHeight('');
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add custom size');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleAdd} style={cpsFormStyle}>
      {error && <div style={{ width: '100%', color: '#b91c1c', fontSize: '12px' }}>{error}</div>}
      <div style={{ flex: '1 1 120px', minWidth: '120px' }}>
        <label htmlFor="op-cps-name" style={cpsLabelStyle}>
          Format Name
        </label>
        <input
          id="op-cps-name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. 12x18 Poster"
          style={inputStyle}
          required
        />
      </div>
      {[
        { id: 'op-cps-w', l: 'Width', v: width, s: setWidth, p: '12' },
        { id: 'op-cps-h', l: 'Height', v: height, s: setHeight, p: '18' },
      ].map((f) => (
        <div key={f.l} style={{ width: '64px' }}>
          <label htmlFor={f.id} style={cpsLabelStyle}>
            {f.l}
          </label>
          <ControlledNumericInput
            id={f.id}
            allowDecimals
            min={0.1}
            value={f.v}
            onChange={(val) => f.s(String(val))}
            placeholder={f.p}
            style={inputStyle}
            required
          />
        </div>
      ))}
      <div style={{ width: '76px' }}>
        <label htmlFor="op-cps-unit" style={cpsLabelStyle}>
          Unit
        </label>
        <select
          id="op-cps-unit"
          value={unit}
          onChange={(e) => setUnit(e.target.value as 'in' | 'mm')}
          style={inputStyle}
        >
          <option value="in">in</option>
          <option value="mm">mm</option>
        </select>
      </div>
      <div style={{ flex: '1 1 120px', minWidth: '120px' }}>
        <label htmlFor="op-cps-printer" style={cpsLabelStyle}>
          Physical Printer
        </label>
        <select
          id="op-cps-printer"
          value={printerId}
          onChange={(e) => setPrinterId(e.target.value)}
          style={inputStyle}
        >
          {printers.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
      <button
        type="submit"
        disabled={submitting || printers.length === 0}
        style={{
          minHeight: '44px',
          padding: '0 16px',
          borderRadius: '6px',
          backgroundColor: '#0284c7',
          color: '#fff',
          fontWeight: 600,
          fontSize: '12px',
          border: 'none',
          cursor: submitting || printers.length === 0 ? 'not-allowed' : 'pointer',
        }}
      >
        {submitting ? 'Adding...' : '+ Add Size'}
      </button>
    </form>
  );
}
