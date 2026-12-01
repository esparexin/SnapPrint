'use client';

import React, { useState } from 'react';
import { AdminCreatePrinterRequest, PrinterRole } from '@snapprint/contracts';
import {
  adminBtnPrimary,
  adminGridStyle,
  adminPrinterInputStyle,
  adminPrinterLabelStyle,
} from './admin-printer-styles';

interface AdminAddPrinterFormProps {
  saving: boolean;
  onCreatePrinter: (payload: AdminCreatePrinterRequest) => Promise<void>;
  onDone: () => void;
}

export function AdminAddPrinterForm({ saving, onCreatePrinter, onDone }: AdminAddPrinterFormProps) {
  const [name, setName] = useState('');
  const [role, setRole] = useState<PrinterRole>('active_bw');
  const [isColor, setIsColor] = useState(false);
  const [isDuplex, setIsDuplex] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await onCreatePrinter({
      name: name.trim(),
      role: !isColor && role === 'active_color' ? 'active_bw' : role,
      isColorSupported: isColor,
      duplexSupport: isDuplex ? 'supported' : 'unsupported',
      supportedPaperSizes: ['A4'],
      supportedDuplexSizes: isDuplex ? ['A4'] : [],
      isEnabled: true,
    });
    setName('');
    onDone();
  };

  return (
    <form
      onSubmit={handleSubmit}
      style={{
        padding: '12px',
        backgroundColor: '#f8fafc',
        border: '1px solid #cbd5e1',
        borderRadius: '8px',
        ...adminGridStyle(150),
        alignItems: 'end',
      }}
    >
      <div>
        <label htmlFor="new-printer-name" style={adminPrinterLabelStyle}>
          Printer Name
        </label>
        <input
          id="new-printer-name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Canon LBP2900"
          style={adminPrinterInputStyle}
          required
        />
      </div>
      <div>
        <label htmlFor="new-printer-role" style={adminPrinterLabelStyle}>
          Role
        </label>
        <select
          id="new-printer-role"
          value={role}
          onChange={(e) => setRole(e.target.value as PrinterRole)}
          style={adminPrinterInputStyle}
        >
          <option value="active_bw">Active B&amp;W</option>
          <option value="active_color" disabled={!isColor}>
            Active Color
          </option>
          <option value="standby">Standby</option>
        </select>
      </div>
      <div>
        <label htmlFor="new-printer-color" style={adminPrinterLabelStyle}>
          Color Mode
        </label>
        <select
          id="new-printer-color"
          value={isColor ? 'color' : 'mono'}
          onChange={(e) => setIsColor(e.target.value === 'color')}
          style={adminPrinterInputStyle}
        >
          <option value="mono">Monochrome</option>
          <option value="color">Color</option>
        </select>
      </div>
      <div>
        <label htmlFor="new-printer-duplex" style={adminPrinterLabelStyle}>
          Duplex Mode
        </label>
        <select
          id="new-printer-duplex"
          value={isDuplex ? 'yes' : 'no'}
          onChange={(e) => setIsDuplex(e.target.value === 'yes')}
          style={adminPrinterInputStyle}
        >
          <option value="no">Single-Sided</option>
          <option value="yes">Duplex Supported</option>
        </select>
      </div>
      <button type="submit" disabled={saving} style={adminBtnPrimary(saving)}>
        {saving ? 'Adding...' : 'Create Printer'}
      </button>
    </form>
  );
}
