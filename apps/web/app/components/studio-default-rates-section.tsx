'use client';

import React, { useState } from 'react';
import { CustomPaperSize, PaperSize, Studio, StudioPrintRatesContract } from '@snapprint/contracts';
import { DEFAULT_DOCUMENT_PRINT_RATES } from '@snapprint/domain';
import { updateStudioSettings, WorkspaceApiError } from '../../src/workspace-client';
import { useAutoDismiss } from '../hooks/use-auto-dismiss';
import { getNoticeBoxStyle } from './operator-portal-styles';
import { getSaveBtnStyle } from './printer-config-styles';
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
  const initialRates: StudioPrintRatesContract =
    studio.settings?.printRates || DEFAULT_DOCUMENT_PRINT_RATES;
  const [rates, setRates] = useState<StudioPrintRatesContract>(initialRates);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'error' | 'saved'; text: string } | null>(null);

  useAutoDismiss(notice?.kind === 'saved' ? notice : null, () => setNotice(null));

  const fallbackSizes: PaperSize[] =
    enabledSizes && enabledSizes.length > 0
      ? enabledSizes.filter((s): s is PaperSize => !s.startsWith('cps_'))
      : ['A4'];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      await updateStudioSettings(studioId, { printRates: rates });
      setNotice({ kind: 'saved', text: '✓ Studio fallback print rates saved.' });
      onSaved?.();
    } catch (err) {
      setNotice({
        kind: 'error',
        text: err instanceof WorkspaceApiError ? err.message : 'Failed to save print rates.',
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
          No physical printers are currently paired. These fallback rates apply to storefront quotes
          until printers are enrolled.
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

      <ShopPrintRatesFields
        printRates={rates}
        supportedPaperSizes={fallbackSizes}
        customSizes={customSizes}
        supportsColor={true}
        supportsBlackAndWhite={true}
        supportsDuplex={false}
        onChange={setRates}
      />

      <div style={{ marginTop: '12px', display: 'flex', justifyContent: 'flex-end' }}>
        <button type="submit" disabled={saving} style={getSaveBtnStyle(saving)}>
          {saving ? 'Saving...' : 'Save Fallback Rates'}
        </button>
      </div>
    </form>
  );
}
