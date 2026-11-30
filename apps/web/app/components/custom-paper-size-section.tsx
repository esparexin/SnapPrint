'use client';

import React, { useEffect, useState } from 'react';
import { CustomPaperSize, PaperSize, StandardPaperSizeDefinition } from '@snapprint/contracts';
import { StudioPrinter } from '../../src/printer-client';
import { deleteCustomPaperSize } from '../../src/printer-capability-client';
import { updateStudioProfile } from '../../src/studio-client';
import { CustomPaperSizeForm } from './custom-paper-size-form';

interface CustomPaperSizeSectionProps {
  studioId: string;
  printers: StudioPrinter[];
  standardSizes: StandardPaperSizeDefinition[];
  customSizes: CustomPaperSize[];
  enabledSizes?: string[];
  onRefreshSizes: () => void;
}

const sizeBtnStyle = (active: boolean, busy: boolean): React.CSSProperties => ({
  fontSize: '12px',
  padding: '4px 10px',
  borderRadius: '6px',
  minHeight: '36px',
  display: 'inline-flex',
  alignItems: 'center',
  gap: '6px',
  cursor: busy ? 'wait' : 'pointer',
  fontWeight: active ? 600 : 400,
  backgroundColor: active ? '#e0f2fe' : '#f8fafc',
  color: active ? '#0369a1' : '#64748b',
  border: active ? '1px solid #7dd3fc' : '1px dashed #cbd5e1',
});

const customBadge: React.CSSProperties = sizeBtnStyle(true, false);

export function CustomPaperSizeSection({
  studioId,
  printers,
  standardSizes,
  customSizes,
  enabledSizes,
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
      onRefreshSizes();
    } catch {
      setLocalSizes(current);
    } finally {
      setBusyId(null);
    }
  };

  const activeSet = new Set(localSizes);

  return (
    <div style={{ marginTop: '20px', borderTop: '1px solid #e2e8f0', paddingTop: '16px' }}>
      <h3 style={{ fontSize: '1rem', fontWeight: 600, color: '#0f172a', margin: '0 0 4px' }}>
        Paper Sizes &amp; Custom Formats
      </h3>
      <p style={{ fontSize: '0.75rem', color: '#64748b', margin: '0 0 12px' }}>
        Click any paper size to enable or disable it for customers. At least one size must remain
        active.
      </p>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '16px' }}>
        {standardSizes.map((s) => {
          const active = activeSet.has(s.id);
          return (
            <button
              key={s.id}
              type="button"
              role="switch"
              aria-checked={active}
              disabled={!!busyId}
              onClick={() => handleToggle(s.id)}
              title={active ? `Disable ${s.name}` : `Enable ${s.name}`}
              style={sizeBtnStyle(active, busyId === s.id)}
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
            {c.unit})
            <button
              type="button"
              onClick={() => handleDelete(c.id)}
              style={{
                background: 'none',
                border: 'none',
                color: '#0369a1',
                fontWeight: 700,
                cursor: 'pointer',
                padding: '0 2px',
                fontSize: '14px',
              }}
              aria-label={`Delete custom size ${c.name}`}
            >
              ×
            </button>
          </span>
        ))}
      </div>

      <CustomPaperSizeForm studioId={studioId} printers={printers} onSuccess={onRefreshSizes} />
    </div>
  );
}
