'use client';

import React, { MutableRefObject, useEffect } from 'react';
import {
  AdminPrinterConfigItem,
  AdminUpdatePrinterRequest,
  StudioPrintRatesContract,
} from '@snapprint/contracts';
import { FormAlert } from '../components/form';
import { ShopPrintRatesFields } from '../components/shop-print-rates-fields';
import { UnsavedChangesModal } from '../components/unsaved-changes-modal';
import {
  type NavGuardFn,
  useRegisterNavGuard,
  useUnsavedChangesGuard,
} from '../hooks/use-unsaved-changes-guard';
import { AdminPrinterSelectGrid } from './admin-printer-select-grid';
import { AdminPrinterSizesPanel } from './admin-printer-sizes-panel';
import { useAdminPrinterConfigForm } from './use-admin-printer-config-form';

export interface AdminPrinterFormHandle {
  isDirty: () => boolean;
  persist: () => Promise<boolean>;
  reset: () => void;
}

interface AdminPrinterConfigPanelProps {
  printer: AdminPrinterConfigItem;
  studioDefaultRates?: StudioPrintRatesContract;
  saving: boolean;
  navGuardRef?: MutableRefObject<NavGuardFn | null>;
  registerFormHandle?: (printerId: string, handle: AdminPrinterFormHandle | null) => void;
  onDirtyChange?: (printerId: string, dirty: boolean) => void;
  onSave: (printerId: string, patch: AdminUpdatePrinterRequest) => Promise<boolean | void>;
  onCreateCustomSize: (
    printerId: string,
    payload: { name: string; width: number; height: number; unit: 'mm' | 'in' }
  ) => Promise<boolean | void>;
  onToggleCustomSize: (id: string, isEnabled: boolean) => Promise<void>;
  onDeleteCustomSize: (id: string) => Promise<void>;
}

export function AdminPrinterConfigPanel({
  printer,
  studioDefaultRates,
  saving,
  navGuardRef,
  registerFormHandle,
  onDirtyChange,
  onSave,
  onCreateCustomSize,
  onToggleCustomSize,
  onDeleteCustomSize,
}: AdminPrinterConfigPanelProps) {
  const form = useAdminPrinterConfigForm({ printer, studioDefaultRates, onSave });
  const guard = useUnsavedChangesGuard({
    isDirty: form.hasUnsavedChanges,
    onDiscard: form.resetDraft,
    saveTrigger: form.persist,
  });
  useRegisterNavGuard(registerFormHandle ? undefined : navGuardRef, guard.guardNavigation);

  useEffect(() => {
    onDirtyChange?.(printer.id, form.hasUnsavedChanges);
  }, [onDirtyChange, printer.id, form.hasUnsavedChanges]);

  useEffect(() => {
    if (!registerFormHandle) return;
    registerFormHandle(printer.id, {
      isDirty: () => form.hasUnsavedChanges,
      persist: form.persist,
      reset: form.resetDraft,
    });
    return () => registerFormHandle(printer.id, null);
  });

  const acceptsColor =
    form.caps.isColor && (form.caps.printMode === 'color_only' || form.caps.printMode === 'both');
  const acceptsBw =
    !form.caps.isColor || form.caps.printMode === 'bw_only' || form.caps.printMode === 'both';

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void form.persist();
      }}
      style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}
    >
      <div style={{ minWidth: 0 }}>
        <div className="admin-card-subtext" style={{ marginTop: 0 }}>
          Driver: {printer.driverName} &middot; Capability Source: {printer.capabilityProvenance}
        </div>
      </div>
      <FormAlert message={form.localError} />
      <AdminPrinterSelectGrid
        printerId={printer.id}
        caps={form.caps}
        onChange={(patch) => form.setCaps((prev) => ({ ...prev, ...patch }))}
      />
      <AdminPrinterSizesPanel
        printerId={printer.id}
        selectedSizes={form.sizes}
        selectedDuplexSizes={form.duplexSizes}
        customSizes={printer.customPaperSizes}
        isDuplexSupported={form.caps.duplexSupport === 'supported'}
        saving={saving}
        onToggleStandardSize={form.toggleSize}
        onToggleDuplexSize={form.toggleDuplex}
        onCreateCustomSize={(p) => onCreateCustomSize(printer.id, p)}
        onToggleCustomSize={onToggleCustomSize}
        onDeleteCustomSize={onDeleteCustomSize}
      />
      <ShopPrintRatesFields
        printRates={form.rates}
        supportedPaperSizes={form.sizes}
        customSizes={printer.customPaperSizes}
        supportsColor={acceptsColor}
        supportsBlackAndWhite={acceptsBw}
        supportsDuplex={form.caps.duplexSupport === 'supported'}
        showFirstPrintPricing={false}
        resetKey={form.rateResetKey}
        onRateValidationChange={form.setRateInputError}
        onChange={form.setRates}
      />
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button type="submit" disabled={saving} className="admin-btn admin-btn--primary">
          {saving ? 'Saving...' : `Save ${printer.name} Configuration`}
        </button>
      </div>
      {!registerFormHandle && <UnsavedChangesModal {...guard.modalProps} />}
    </form>
  );
}
