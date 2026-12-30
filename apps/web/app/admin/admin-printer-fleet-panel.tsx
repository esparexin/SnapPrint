'use client';

import React from 'react';
import { AdminPrinterConfigItem } from '@snapprint/contracts';

interface AdminPrinterFleetPanelProps {
  printers: AdminPrinterConfigItem[];
  selectedPrinterId: string;
  onSelectPrinter: (id: string) => void;
}

export function AdminPrinterFleetPanel({
  printers,
  selectedPrinterId,
  onSelectPrinter,
}: AdminPrinterFleetPanelProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <h3 className="admin-section-title" style={{ margin: 0 }}>
        Assigned Printers ({printers.length})
      </h3>

      {printers.length === 0 ? (
        <div
          className="admin-subpanel"
          style={{ borderStyle: 'dashed', fontSize: '0.8125rem', color: 'var(--color-muted)' }}
        >
          No printers registered for this studio yet. Waiting for the Operator&rsquo;s workstation
          agent to register and sync hardware.
        </div>
      ) : (
        <div role="tablist" aria-label="Studio Printers" className="admin-printer-fleet-grid">
          {printers.map((p) => {
            const active = p.id === selectedPrinterId;
            return (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectPrinter(p.id)}
                className={`admin-printer-card${active ? ' admin-printer-card--active' : ''}`}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '0.5rem',
                    width: '100%',
                  }}
                >
                  <strong
                    style={{
                      fontSize: '0.8125rem',
                      color: 'var(--color-text)',
                      overflowWrap: 'anywhere',
                    }}
                  >
                    {p.name}
                  </strong>
                  <span
                    className={`admin-badge ${
                      p.isEnabled ? 'admin-badge--success' : 'admin-badge--danger'
                    }`}
                  >
                    {p.isEnabled ? 'Enabled' : 'Disabled'}
                  </span>
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--color-muted)' }}>
                  {p.status} &middot; {p.isColorSupported ? 'Color' : 'B&W'} &middot;{' '}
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
