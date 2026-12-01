'use client';

import React, { useEffect, useState } from 'react';
import { CustomPaperSize, PaperSize, StandardPaperSizeDefinition } from '@snapprint/contracts';
import { StudioPrinter } from '../../src/printer-client';
import { clearPaperSizesCache, deleteCustomPaperSize } from '../../src/printer-capability-client';
import { updateStudioProfile } from '../../src/studio-client';
import { CustomPaperSizeForm } from './custom-paper-size-form';
import { cpsDeleteBtnStyle, getSizeBtnStyle } from './printer-config-styles';

interface CustomPaperSizeSectionProps {
  studioId: string;
  printers: StudioPrinter[];
  standardSizes: StandardPaperSizeDefinition[];
  customSizes: CustomPaperSize[];
  enabledSizes?: string[];
  adminManagedConfig?: boolean;
  onRefreshSizes: () => void;
}

const customBadge = getSizeBtnStyle(true, false);

export function CustomPaperSizeSection({
  studioId,
  printers,
  standardSizes,
  customSizes,
  enabledSizes,
  adminManagedConfig = false,
  onRefreshSizes,
}: CustomPaperSizeSectionProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [localSizes, setLocalSizes] = useState<string[]>(enabledSizes ?? ['A4']);

  useEffect(() => {
    if (!busyId && enabledSizes) setLocalSizes(enabledSizes);
  }, [enabledSizes, busyId]);

  const handleDelete = async (id: string) => {
    try {
      await deleteCustomPaperSize(studioId, id);
      onRefreshSizes();
    } catch {
      /* ignore */
    }
  };

  const handleToggle = async (sizeId: string) => {
    if (busyId) return;
    const current = localSizes.length > 0 ? localSizes : ['A4'];
    if (current.includes(sizeId) && current.length <= 1) return;
    const next = current.includes(sizeId)
      ? current.filter((s) => s !== sizeId)
      : [...current, sizeId];
    setLocalSizes(next);
    setBusyId(sizeId);
    try {
      await updateStudioProfile(studioId, {
        capabilities: { supportedPaperSizes: next as PaperSize[] },
      });
      clearPaperSizesCache(studioId);
      onRefreshSizes();
    } catch {
      setLocalSizes(current);
    } finally {
      setBusyId(null);
    }
  };

  const hasPrinters = printers.length > 0;
  const activeSet = new Set(
    hasPrinters ? printers.flatMap((p) => p.supportedPaperSizes || []) : localSizes
  );
  const standardLocked = adminManagedConfig || hasPrinters;

  return (
    <div style={{ marginTop: '20px', borderTop: '1px solid #e2e8f0', paddingTop: '16px' }}>
      <h3 style={{ fontSize: '1rem', fontWeight: 600, color: '#0f172a', margin: '0 0 4px' }}>
        Paper Sizes &amp; Custom Formats
      </h3>
      <p style={{ fontSize: '0.75rem', color: '#64748b', margin: '0 0 12px' }}>
        {adminManagedConfig
          ? 'Paper sizes and custom formats are centrally managed by Platform Admin.'
          : hasPrinters
            ? 'Standard paper sizes are derived from your active printers. Edit per-printer sizes in the Printers tab or add a custom format below.'
            : 'Click any paper size to enable or disable it for customers. At least one size must remain active.'}
      </p>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '16px' }}>
        {standardSizes.map((s) => {
          const active = activeSet.has(s.id as PaperSize);
          return (
            <button
              key={s.id}
              type="button"
              role="switch"
              aria-checked={active}
              disabled={!!busyId || standardLocked}
              onClick={() => !standardLocked && handleToggle(s.id)}
              title={
                adminManagedConfig
                  ? 'Managed by Platform Admin'
                  : hasPrinters
                    ? 'Configure paper sizes per printer in the Printers tab'
                    : active
                      ? `Disable ${s.name}`
                      : `Enable ${s.name}`
              }
              style={getSizeBtnStyle(active, busyId === s.id)}
            >
              <span>{active ? '✓' : '✕'}</span>
              <span>
                {s.name} ({s.widthMm}×{s.heightMm}mm)
              </span>
              <span style={{ fontSize: '10px', opacity: 0.85 }}>{active ? 'Active' : 'Off'}</span>
            </button>
          );
        })}
        {customSizes.map((c) => (
          <span key={c.id} style={customBadge}>
            ★ {c.name} ({c.width}×{c.height}
            {c.unit}) {!c.isEnabled && '(Off)'}
            {!adminManagedConfig && (
              <button
                type="button"
                onClick={() => handleDelete(c.id)}
                style={cpsDeleteBtnStyle}
                aria-label={`Delete custom size ${c.name}`}
              >
                ×
              </button>
            )}
          </span>
        ))}
      </div>

      {!adminManagedConfig && (
        <CustomPaperSizeForm studioId={studioId} printers={printers} onSuccess={onRefreshSizes} />
      )}
    </div>
  );
}
