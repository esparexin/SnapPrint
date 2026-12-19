'use client';

import React, { useMemo } from 'react';
import { CustomPaperSize, PrinterPrintMode, Studio } from '@snapprint/contracts';
import { StudioPrinter } from '../../src/printer-client';
import { PrinterConfigEditor } from './printer-config-editor';

interface PrinterExpandedPanelProps {
  studioId: string;
  studio: Studio;
  printer: StudioPrinter;
  customSizes: CustomPaperSize[];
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
  draftPrintMode,
  onConfigSaved,
  onDirtyChange,
  onCloseAfterSave,
  saveTriggerRef,
}: PrinterExpandedPanelProps) {
  const printerCustomSizes = useMemo(
    () => customSizes.filter((c) => c.printerId === printer.id),
    [customSizes, printer.id]
  );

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
