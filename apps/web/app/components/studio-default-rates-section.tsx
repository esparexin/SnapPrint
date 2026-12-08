'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CustomPaperSize, PaperSize, Studio, StudioPrintRatesContract } from '@snapprint/contracts';
import { DEFAULT_DOCUMENT_PRINT_RATES } from '@snapprint/domain';
import { clearPaperSizesCache } from '../../src/printer-capability-client';
import { updateStudioProfile } from '../../src/studio-client';
import { updateStudioSettings, WorkspaceApiError } from '../../src/workspace-client';
import { useAutoDismiss } from '../hooks/use-auto-dismiss';
import { getNoticeBoxStyle } from './operator-portal-styles';
import { getSaveBtnStyle } from './printer-config-styles';
import { PrinterPaperSizePicker } from './printer-paper-size-picker';
import { ShopPrintRatesFields } from './shop-print-rates-fields';

interface StudioDefaultRatesSectionProps {
  studioId: string;
  studio: Studio;
  customSizes?: CustomPaperSize[];
  enabledSizes?: string[];
  onSaved?: () => void;
}

export function StudioDefaultRatesSection({
  studioId,
  studio,
  customSizes,
  enabledSizes,
  onSaved,
}: StudioDefaultRatesSectionProps) {
  const initialRates = useMemo<StudioPrintRatesContract>(
    () => studio.settings?.printRates || DEFAULT_DOCUMENT_PRINT_RATES,
    [studio.settings?.printRates]
  );
  const initialSizes = useMemo<PaperSize[]>(
    () =>
      enabledSizes && enabledSizes.length > 0
        ? enabledSizes.filter((s): s is PaperSize => !s.startsWith('cps_'))
        : ['A4'],
    [enabledSizes]
  );

  const [rates, setRates] = useState<StudioPrintRatesContract>(initialRates);
  const [fallbackSizes, setFallbackSizes] = useState<PaperSize[]>(initialSizes);
  const [selectedRateSize, setSelectedRateSize] = useState<PaperSize>(initialSizes[0] ?? 'A4');
  const activeRateSize: PaperSize = fallbackSizes.includes(selectedRateSize)
    ? selectedRateSize
    : (fallbackSizes[0] ?? 'A4');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'error' | 'saved'; text: string } | null>(null);
  const isDirtyRef = useRef(false);

  useAutoDismiss(notice?.kind === 'saved' ? notice : null, () => setNotice(null));

  useEffect(() => {
    if (!isDirtyRef.current) {
      setRates(initialRates);
      setFallbackSizes(initialSizes);
    }
  }, [initialRates, initialSizes]);

  const handleToggleSize = (size: PaperSize) => {
    if (fallbackSizes.includes(size) && fallbackSizes.length <= 1) {
      return setNotice({ kind: 'error', text: 'At least one paper size must remain enabled.' });
    }
    const wasSelected = fallbackSizes.includes(size);
    isDirtyRef.current = true;
    setNotice(null);
    setFallbackSizes((prev) => (wasSelected ? prev.filter((s) => s !== size) : [...prev, size]));
    if (!wasSelected) setSelectedRateSize(size);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      await Promise.all([
        updateStudioProfile(studioId, { capabilities: { supportedPaperSizes: fallbackSizes } }),
        updateStudioSettings(studioId, { printRates: rates }),
      ]);
      clearPaperSizesCache(studioId);
      isDirtyRef.current = false;
      setNotice({ kind: 'saved', text: 'Studio fallback paper sizes & print rates saved.' });
      onSaved?.();
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof WorkspaceApiError ? err.message : 'Failed to save fallback settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      style={{ borderTop: '2px solid #e2e8f0', paddingTop: '16px', marginTop: '12px' }}
    >
      <div style={{ marginBottom: '12px' }}>
        <h4 style={{ margin: 0, fontSize: '0.9375rem', fontWeight: 700, color: '#0f172a' }}>
          Studio Fallback Print Rates (No Connected Printers)
        </h4>
        <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
          No physical printers are currently paired. Configure fallback paper sizes and rates for
          storefront quotes until printers are enrolled.
        </span>
      </div>

      {notice && (
        <div
          role={notice.kind === 'error' ? 'alert' : 'status'}
          style={{ ...getNoticeBoxStyle(notice.kind), marginBottom: '12px' }}
        >
          {notice.text}
        </div>
      )}

      <PrinterPaperSizePicker
        selectedSizes={fallbackSizes}
        activeSize={activeRateSize}
        onSelectSize={setSelectedRateSize}
        onToggleSize={handleToggleSize}
      />

      <ShopPrintRatesFields
        printRates={rates}
        supportedPaperSizes={fallbackSizes}
        activeSize={activeRateSize}
        hideSizeSelector
        customSizes={customSizes}
        supportsColor
        supportsBlackAndWhite
        supportsDuplex={false}
        onChange={(next) => ((isDirtyRef.current = true), setRates(next))}
      />

      <div style={{ marginTop: '12px', display: 'flex', justifyContent: 'flex-end' }}>
        <button type="submit" disabled={saving} style={getSaveBtnStyle(saving)}>
          {saving ? 'Saving...' : 'Save Fallback Rates'}
        </button>
      </div>
    </form>
  );
}
