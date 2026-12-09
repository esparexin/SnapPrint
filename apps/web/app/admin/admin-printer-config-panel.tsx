'use client';

import React, { MutableRefObject } from 'react';
import {
  AdminPrinterConfigItem,
  AdminUpdatePrinterRequest,
  StudioPrintRatesContract,
} from '@snapprint/contracts';
import { ShopPrintRatesFields } from '../components/shop-print-rates-fields';
import { UnsavedChangesModal } from '../components/unsaved-changes-modal';
import {
  type NavGuardFn,
  useRegisterNavGuard,
  useUnsavedChangesGuard,
} from '../hooks/use-unsaved-changes-guard';
import { AdminPrinterSelectGrid } from './admin-printer-select-grid';
import { AdminPrinterSizesPanel } from './admin-printer-sizes-panel';
import {
  adminBtnDanger,
  adminBtnPrimary,
  adminFormStackStyle,
  adminHeaderBetweenStyle,
  adminNoticeStyle,
  adminPrinterHeadingStyle,
} from './admin-printer-styles';
import { useAdminPrinterConfigForm } from './use-admin-printer-config-form';

interface AdminPrinterConfigPanelProps {
  printer: AdminPrinterConfigItem;
  studioDefaultRates?: StudioPrintRatesContract;
  saving: boolean;
  navGuardRef?: MutableRefObject<NavGuardFn | null>;
  onSave: (printerId: string, patch: AdminUpdatePrinterRequest) => Promise<boolean | void>;
  onDelete: (printerId: string) => void | Promise<void>;
  onCreateCustomSize: (
    printerId: string,
    payload: { name: string; width: number; height: number; unit: 'mm' | 'in' }
  ) => Promise<void>;
  onToggleCustomSize: (id: string, isEnabled: boolean) => Promise<void>;
  onDeleteCustomSize: (id: string) => Promise<void>;
}

export function AdminPrinterConfigPanel({
  printer,
  studioDefaultRates,
  saving,
  navGuardRef,
  onSave,
  onDelete,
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
  useRegisterNavGuard(navGuardRef, guard.guardNavigation);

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
      style={adminFormStackStyle}
    >
      <div style={adminHeaderBetweenStyle}>
        <div style={{ minWidth: 0 }}>
          <h4 style={adminPrinterHeadingStyle}>{printer.name}</h4>
          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
            Driver: {printer.driverName} &bull; Capability Source: {printer.capabilityProvenance}
          </div>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => void onDelete(printer.id)}
          style={adminBtnDanger}
        >
          Remove Printer
        </button>
      </div>
      {form.localError && (
        <div role="alert" style={adminNoticeStyle('error')}>
          {form.localError}
        </div>
      )}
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
        onChange={form.setRates}
      />
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button type="submit" disabled={saving} style={adminBtnPrimary(saving)}>
          {saving ? 'Saving...' : `Save ${printer.name} Configuration`}
        </button>
      </div>
      <UnsavedChangesModal {...guard.modalProps} />
    </form>
  );
}
