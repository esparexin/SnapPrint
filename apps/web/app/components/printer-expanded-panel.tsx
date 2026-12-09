'use client';

import React from 'react';
import { CustomPaperSize, PrinterPrintMode, Studio } from '@snapprint/contracts';
import { StudioPrinter } from '../../src/printer-client';
import { PrinterAdminManagedCard } from './printer-admin-managed-card';
import { PrinterConfigEditor } from './printer-config-editor';

interface PrinterExpandedPanelProps {
  studioId: string;
  studio: Studio;
  printer: StudioPrinter;
  customSizes: CustomPaperSize[];
  adminManagedConfig: boolean;
  draftPrintMode?: PrinterPrintMode | null;
  onConfigSaved: () => void | Promise<void>;
  onDirtyChange: (dirty: boolean) => void;
  onCloseAfterSave: () => void;
  saveTriggerRef: React.MutableRefObject<(() => Promise<boolean>) | null>;
}

export function PrinterExpandedPanel({
  studioId,
  studio,
  printer,
  customSizes,
  adminManagedConfig,
  draftPrintMode,
  onConfigSaved,
  onDirtyChange,
  onCloseAfterSave,
  saveTriggerRef,
}: PrinterExpandedPanelProps) {
  const printerCustomSizes = customSizes.filter((c) => c.printerId === printer.id);
  const isLocked = adminManagedConfig || Boolean(printer.configLock?.managedByAdmin);

  if (isLocked) {
    return (
      <PrinterAdminManagedCard
        key={printer.id}
        printer={printer}
        customSizes={printerCustomSizes}
        studioRates={studio.settings?.printRates}
      />
    );
  }

  return (
    <PrinterConfigEditor
      key={printer.id}
      studioId={studioId}
      printer={printer}
      customSizes={printerCustomSizes}
      studioRates={studio.settings?.printRates}
      draftPrintMode={draftPrintMode}
      onConfigSaved={onConfigSaved}
      onDirtyChange={onDirtyChange}
      onCloseAfterSave={onCloseAfterSave}
      saveTriggerRef={saveTriggerRef}
    />
  );
}
