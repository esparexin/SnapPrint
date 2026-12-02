'use client';

import React from 'react';
import { AdminPrinterCapsState, buildAdminPrinterSelects } from './admin-printer-selects';
import {
  adminGridStyle,
  adminPrinterInputStyle,
  adminPrinterLabelStyle,
} from './admin-printer-styles';

interface AdminPrinterSelectGridProps {
  printerId: string;
  caps: AdminPrinterCapsState;
  onChange: (patch: Partial<AdminPrinterCapsState>) => void;
}

export function AdminPrinterSelectGrid({ printerId, caps, onChange }: AdminPrinterSelectGridProps) {
  const selects = buildAdminPrinterSelects(printerId, caps, onChange);

  return (
    <div style={adminGridStyle(170)}>
      {selects.map((f) => (
        <div key={f.id}>
          <label htmlFor={f.id} style={adminPrinterLabelStyle}>
            {f.label}
          </label>
          <select
            id={f.id}
            value={f.value}
            onChange={(e) => f.onChange(e.target.value)}
            style={adminPrinterInputStyle}
          >
            {f.opts.map((o) => (
              <option key={o.v} value={o.v} disabled={Boolean(o.disabled)}>
                {o.l}
              </option>
            ))}
          </select>
        </div>
      ))}
    </div>
  );
}
