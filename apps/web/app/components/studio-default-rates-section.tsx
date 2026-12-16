'use client';

import React, { MutableRefObject } from 'react';
import { CustomPaperSize, Studio } from '@snapprint/contracts';
import { useStudioDefaultRatesForm } from '../hooks/use-studio-default-rates-form';
import {
  type NavGuardFn,
  useRegisterNavGuard,
  useUnsavedChangesGuard,
} from '../hooks/use-unsaved-changes-guard';
import { getNoticeBoxStyle } from './operator-portal-styles';
import { getSaveBtnStyle } from './printer-config-styles';
import { PrinterPaperSizePicker } from './printer-paper-size-picker';
import { ShopPrintRatesFields } from './shop-print-rates-fields';
import { UnsavedChangesModal } from './unsaved-changes-modal';

interface StudioDefaultRatesSectionProps {
  studioId: string;
  studio: Studio;
  customSizes?: CustomPaperSize[];
  enabledSizes?: string[];
  navGuardRef?: MutableRefObject<NavGuardFn | null>;
  onSaved?: () => void;
}

export function StudioDefaultRatesSection({
  studioId,
  studio,
  customSizes,
  enabledSizes,
  navGuardRef,
  onSaved,
}: StudioDefaultRatesSectionProps) {
  const form = useStudioDefaultRatesForm({ studioId, studio, enabledSizes, onSaved });
  const guard = useUnsavedChangesGuard({
    isDirty: form.hasUnsavedChanges,
    saveTrigger: form.persistFallback,
    onDiscard: form.resetDraft,
  });
  useRegisterNavGuard(navGuardRef, guard.guardNavigation);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void form.persistFallback();
      }}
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

      {form.notice && (
        <div
          role={form.notice.kind === 'error' ? 'alert' : 'status'}
          style={{ ...getNoticeBoxStyle(form.notice.kind), marginBottom: '12px' }}
        >
          {form.notice.text}
        </div>
      )}

      <PrinterPaperSizePicker
        selectedSizes={form.fallbackSizes}
        activeSize={form.activeRateSize}
        onSelectSize={form.setSelectedRateSize}
        onToggleSize={form.handleToggleSize}
      />

      <ShopPrintRatesFields
        printRates={form.rates}
        supportedPaperSizes={form.fallbackSizes}
        activeSize={form.activeRateSize}
        hideSizeSelector
        customSizes={customSizes}
        supportsColor
        supportsBlackAndWhite
        supportsDuplex={false}
        resetKey={form.rateResetKey}
        onRateValidationChange={form.setRateInputError}
        onChange={form.setRates}
      />

      <div style={{ marginTop: '12px', display: 'flex', justifyContent: 'flex-end' }}>
        <button type="submit" disabled={form.saving} style={getSaveBtnStyle(form.saving)}>
          {form.saving ? 'Saving...' : 'Save Fallback Rates'}
        </button>
      </div>

      <UnsavedChangesModal {...guard.modalProps} />
    </form>
  );
}
