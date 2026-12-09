'use client';

import React, { MutableRefObject } from 'react';
import { CustomPaperSize, Studio } from '@snapprint/contracts';
import { normalizePrinterRole } from '@snapprint/domain';
import { StudioPrinter } from '../../src/printer-client';
import { usePrinterExpandState } from '../hooks/use-printer-expand-state';
import { type NavGuardFn, useRegisterNavGuard } from '../hooks/use-unsaved-changes-guard';
import { PrinterAdminManagedCard } from './printer-admin-managed-card';
import { PrinterConfigEditor } from './printer-config-editor';
import { getPrinterTabStyle } from './printer-config-styles';
import { StudioDefaultRatesSection } from './studio-default-rates-section';
import { UnsavedPrinterChangesModal } from './unsaved-printer-changes-modal';

interface PrinterPageSetupSectionProps {
  studioId: string;
  printers: StudioPrinter[];
  studio: Studio;
  customSizes?: CustomPaperSize[];
  enabledSizes?: string[];
  adminManagedConfig?: boolean;
  defaultExpandedPrinterId?: string | null;
  navGuardRef?: MutableRefObject<NavGuardFn | null>;
  onRefresh?: () => void;
}

export function PrinterPageSetupSection({
  studioId,
  printers,
  studio,
  customSizes,
  enabledSizes,
  adminManagedConfig = false,
  defaultExpandedPrinterId = null,
  navGuardRef,
  onRefresh,
}: PrinterPageSetupSectionProps) {
  const expand = usePrinterExpandState({ initialExpandedId: defaultExpandedPrinterId });
  useRegisterNavGuard(printers.length > 0 ? navGuardRef : undefined, expand.guardNavigation);

  if (printers.length === 0) {
    return (
      <StudioDefaultRatesSection
        studioId={studioId}
        studio={studio}
        customSizes={customSizes}
        enabledSizes={enabledSizes}
        navGuardRef={navGuardRef}
        onSaved={onRefresh}
      />
    );
  }

  const activePrinter = printers.find((p) => p.id === expand.expandedPrinterId) || null;
  const printerCustomSizes = activePrinter
    ? customSizes?.filter((c) => c.printerId === activePrinter.id)
    : undefined;
  const isLocked = adminManagedConfig || Boolean(activePrinter?.configLock?.managedByAdmin);

  return (
    <div style={{ borderTop: '2px solid #e2e8f0', paddingTop: '16px', marginTop: '12px' }}>
      <div style={{ marginBottom: '12px' }}>
        <h4 style={{ margin: 0, fontSize: '0.9375rem', fontWeight: 700, color: '#0f172a' }}>
          Printer Configuration &amp; Pricing
        </h4>
        <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
          Click a printer name to configure its supported paper sizes and pricing.
        </span>
      </div>

      <div
        role="tablist"
        aria-label="Studio Printers"
        style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}
      >
        {printers.map((p) => {
          const isSelected = p.id === expand.expandedPrinterId;
          const roleLabel =
            p.isEnabled === false
              ? 'Disabled'
              : normalizePrinterRole(p.role) === 'primary'
                ? 'Primary'
                : 'Backup';
          return (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => expand.requestSelectPrinter(p.id)}
              style={getPrinterTabStyle(isSelected)}
            >
              <span>{p.name}</span>
              <span style={{ fontSize: '0.75rem', opacity: 0.8 }}>{roleLabel}</span>
            </button>
          );
        })}
      </div>

      {activePrinter &&
        (isLocked ? (
          <PrinterAdminManagedCard
            key={activePrinter.id}
            printer={activePrinter}
            customSizes={printerCustomSizes}
            studioRates={studio.settings?.printRates}
          />
        ) : (
          <PrinterConfigEditor
            key={activePrinter.id}
            studioId={studioId}
            printer={activePrinter}
            customSizes={printerCustomSizes}
            studioRates={studio.settings?.printRates}
            onConfigSaved={onRefresh}
            onDirtyChange={expand.setHasUnsavedChanges}
            onCloseAfterSave={expand.closeAfterSave}
            saveTriggerRef={expand.saveTriggerRef}
          />
        ))}

      <UnsavedPrinterChangesModal
        pendingAction={expand.pendingAction}
        saving={expand.savingSwitch}
        error={expand.switchError}
        onSaveAndSwitch={expand.handleSaveAndProceed}
        onDiscardAndSwitch={expand.handleDiscardAndProceed}
        onCancel={expand.handleCancelSwitch}
      />
    </div>
  );
}
