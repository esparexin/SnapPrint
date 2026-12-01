'use client';

import React, { useState } from 'react';
import { AdminCreatePrinterRequest, AdminPrinterConfigItem } from '@snapprint/contracts';
import { AdminAddPrinterForm } from './admin-add-printer-form';
import { adminGridStyle, adminTabBtn } from './admin-printer-styles';

interface AdminPrinterFleetPanelProps {
  printers: AdminPrinterConfigItem[];
  selectedPrinterId: string;
  saving: boolean;
  onSelectPrinter: (id: string) => void;
  onCreatePrinter: (payload: AdminCreatePrinterRequest) => Promise<void>;
}

const getPrinterCardBtn = (active: boolean): React.CSSProperties => ({
  minHeight: '56px',
  padding: '10px 12px',
  borderRadius: '8px',
  border: `1.5px solid ${active ? '#0284c7' : '#cbd5e1'}`,
  backgroundColor: active ? '#f0f9ff' : '#ffffff',
  textAlign: 'left',
  cursor: 'pointer',
  display: 'flex',
  flexDirection: 'column',
  gap: '4px',
});

export function AdminPrinterFleetPanel({
  printers,
  selectedPrinterId,
  saving,
  onSelectPrinter,
  onCreatePrinter,
}: AdminPrinterFleetPanelProps) {
  const [showAdd, setShowAdd] = useState(false);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '8px',
        }}
      >
        <h3 style={{ margin: 0, fontSize: '0.9375rem', fontWeight: 700, color: '#0f172a' }}>
          Assigned Printers ({printers.length})
        </h3>
        <button type="button" onClick={() => setShowAdd((v) => !v)} style={adminTabBtn(showAdd)}>
          {showAdd ? 'Cancel Add Printer' : 'Add Printer'}
        </button>
      </div>

      {showAdd && (
        <AdminAddPrinterForm
          saving={saving}
          onCreatePrinter={onCreatePrinter}
          onDone={() => setShowAdd(false)}
        />
      )}

      {printers.length === 0 ? (
        <div
          style={{
            padding: '16px',
            backgroundColor: '#f8fafc',
            border: '1px dashed #cbd5e1',
            borderRadius: '8px',
            fontSize: '0.875rem',
            color: '#64748b',
          }}
        >
          No printers registered for this studio yet. Click &ldquo;Add Printer&rdquo; above or wait
          for the Operator&rsquo;s workstation agent to sync hardware.
        </div>
      ) : (
        <div role="tablist" aria-label="Studio Printers" style={adminGridStyle(220)}>
          {printers.map((p) => {
            const active = p.id === selectedPrinterId;
            return (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectPrinter(p.id)}
                style={getPrinterCardBtn(active)}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '6px',
                    width: '100%',
                  }}
                >
                  <strong
                    style={{ fontSize: '0.875rem', color: '#0f172a', overflowWrap: 'anywhere' }}
                  >
                    {p.name}
                  </strong>
                  <span
                    style={{
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      padding: '2px 6px',
                      borderRadius: '4px',
                      backgroundColor: p.isEnabled ? '#dcfce7' : '#fee2e2',
                      color: p.isEnabled ? '#166534' : '#991b1b',
                    }}
                  >
                    {p.isEnabled ? 'Enabled' : 'Disabled'}
                  </span>
                </div>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                  {p.status} &bull; {p.isColorSupported ? 'Color' : 'B&W'} &bull;{' '}
                  {p.supportedPaperSizes.length} size(s)
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
