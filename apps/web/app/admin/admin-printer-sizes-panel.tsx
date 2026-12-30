'use client';

import React from 'react';
import { CustomPaperSize, PaperSize, STANDARD_PAPER_CATALOGUE } from '@snapprint/contracts';
import { resolveCompactPaperSizeLabel } from '@snapprint/domain';
import { PaperSizeTile } from '../components/paper-size-tile';
import { compactSizeGridStyle } from '../components/printer-compact-styles';
import { AdminCustomSizeForm } from './admin-custom-size-form';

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
  }) => Promise<boolean | void>;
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
        gap: '0.875rem',
        borderTop: '1px solid var(--admin-border, #e2e8f0)',
        paddingTop: '0.875rem',
      }}
    >
      <div>
        <div className="admin-section-title">Standard Paper Sizes</div>
        <div style={compactSizeGridStyle}>
          {STANDARD_PAPER_CATALOGUE.map((s) => {
            const size = s.id as PaperSize;
            const active = selectedSizes.includes(size);
            return (
              <PaperSizeTile
                key={size}
                size={size}
                label={resolveCompactPaperSizeLabel(size)}
                dimensions=""
                isSelected={active}
                onToggle={onToggleStandardSize}
              />
            );
          })}
        </div>
      </div>

      <div>
        <div className="admin-section-title">Custom Paper Sizes (This Printer Only)</div>
        {customSizes.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.5rem' }}>
            {customSizes.map((c) => (
              <div
                key={c.id}
                className={`admin-chip-btn${c.isEnabled ? ' admin-chip-btn--active' : ''}`}
                style={{ cursor: 'default' }}
              >
                <span>
                  {c.name} ({c.width}x{c.height} {c.unit})
                </span>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onToggleCustomSize(c.id, !c.isEnabled)}
                  className="admin-btn admin-btn--sm admin-btn--secondary"
                >
                  {c.isEnabled ? 'Disable' : 'Enable'}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onDeleteCustomSize(c.id)}
                  aria-label={`Delete ${c.name}`}
                  className="admin-btn admin-btn--sm admin-btn--danger"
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
          <div className="admin-section-title">
            Duplex-Enabled Paper Sizes (leave empty to allow all enabled sizes)
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            {selectedSizes.map((size) => {
              const active = selectedDuplexSizes.includes(size);
              return (
                <button
                  key={size}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onToggleDuplexSize(size)}
                  className={`admin-chip-btn${active ? ' admin-chip-btn--active' : ''}`}
                >
                  <span>{resolveCompactPaperSizeLabel(size, customSizes)}</span>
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
