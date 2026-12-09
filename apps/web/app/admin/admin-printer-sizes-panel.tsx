'use client';

import React from 'react';
import { CustomPaperSize, PaperSize, STANDARD_PAPER_CATALOGUE } from '@snapprint/contracts';
import { resolveFormatLabel } from '@snapprint/domain';
import { AdminCustomSizeForm } from './admin-custom-size-form';
import {
  adminChipBtnStyle,
  adminMiniBtnStyle,
  adminSectionTitleStyle,
} from './admin-printer-styles';

interface AdminPrinterSizesPanelProps {
  printerId: string;
  selectedSizes: PaperSize[];
  selectedDuplexSizes: PaperSize[];
  customSizes: CustomPaperSize[];
  isDuplexSupported: boolean;
  saving: boolean;
  onToggleStandardSize: (size: PaperSize) => void;
  onToggleDuplexSize: (size: PaperSize) => void;
  onCreateCustomSize: (payload: {
    name: string;
    width: number;
    height: number;
    unit: 'mm' | 'in';
  }) => Promise<void>;
  onToggleCustomSize: (id: string, isEnabled: boolean) => Promise<void>;
  onDeleteCustomSize: (id: string) => Promise<void>;
}

export function AdminPrinterSizesPanel({
  printerId,
  selectedSizes,
  selectedDuplexSizes,
  customSizes,
  isDuplexSupported,
  saving,
  onToggleStandardSize,
  onToggleDuplexSize,
  onCreateCustomSize,
  onToggleCustomSize,
  onDeleteCustomSize,
}: AdminPrinterSizesPanelProps) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
        borderTop: '1px solid #e2e8f0',
        paddingTop: '14px',
      }}
    >
      <div>
        <div style={adminSectionTitleStyle}>Standard Paper Sizes</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {STANDARD_PAPER_CATALOGUE.map((s) => {
            const active = selectedSizes.includes(s.id as PaperSize);
            return (
              <button
                key={s.id}
                type="button"
                aria-pressed={active}
                onClick={() => onToggleStandardSize(s.id as PaperSize)}
                style={adminChipBtnStyle(active)}
              >
                <span>{s.name}</span>
                <span style={{ fontSize: '0.7rem', opacity: 0.8 }}>
                  {s.widthMm}x{s.heightMm}mm
                </span>
                <span style={{ fontSize: '0.7rem', textTransform: 'uppercase' }}>
                  {active ? 'On' : 'Off'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div style={adminSectionTitleStyle}>Custom Paper Sizes (This Printer Only)</div>
        {customSizes.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
            {customSizes.map((c) => (
              <div key={c.id} style={{ ...adminChipBtnStyle(c.isEnabled), cursor: 'default' }}>
                <span>
                  {c.name} ({c.width}x{c.height} {c.unit})
                </span>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onToggleCustomSize(c.id, !c.isEnabled)}
                  style={adminMiniBtnStyle(false)}
                >
                  {c.isEnabled ? 'Disable' : 'Enable'}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onDeleteCustomSize(c.id)}
                  aria-label={`Delete ${c.name}`}
                  style={adminMiniBtnStyle(true)}
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}
        <AdminCustomSizeForm
          printerId={printerId}
          saving={saving}
          onCreateCustomSize={onCreateCustomSize}
        />
      </div>

      {isDuplexSupported && (
        <div>
          <div style={adminSectionTitleStyle}>
            Duplex-Enabled Paper Sizes (leave empty to allow all enabled sizes)
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {selectedSizes.map((size) => {
              const active = selectedDuplexSizes.includes(size);
              return (
                <button
                  key={size}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onToggleDuplexSize(size)}
                  style={adminChipBtnStyle(active)}
                >
                  <span>{resolveFormatLabel(size, customSizes)}</span>
                  <span style={{ fontSize: '0.7rem' }}>{active ? 'Duplex On' : 'Auto'}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
