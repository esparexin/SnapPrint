'use client';

import React from 'react';
import { SelectField } from '../components/form';
import { AdminPrinterCapsState, buildAdminPrinterSelects } from './admin-printer-selects';

interface AdminPrinterSelectGridProps {
  printerId: string;
  caps: AdminPrinterCapsState;
  onChange: (patch: Partial<AdminPrinterCapsState>) => void;
}

export function AdminPrinterSelectGrid({ printerId, caps, onChange }: AdminPrinterSelectGridProps) {
  const selects = buildAdminPrinterSelects(printerId, caps, onChange);

  return (
    <div className="admin-printer-select-grid">
      {selects.map((f) => (
        <SelectField
          key={f.id}
          id={f.id}
          label={f.label}
          compact
          value={f.value}
          onChange={(e) => f.onChange(e.target.value)}
        >
          {f.opts.map((o) => (
            <option key={o.v} value={o.v} disabled={Boolean(o.disabled)}>
              {o.l}
            </option>
          ))}
        </SelectField>
      ))}
    </div>
  );
}
