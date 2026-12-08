'use client';

import React, { useEffect } from 'react';
import { CustomPaperSize, Studio } from '@snapprint/contracts';
import { AgentDevice, StudioPrinter } from '../../src/printer-client';
import { PrinterConfigPatch } from '../hooks/use-printer-fleet-data';
import { usePrinterExpandState } from '../hooks/use-printer-expand-state';
import { EmptyPrinterState } from './empty-printer-state';
import { PrinterExpandedPanel } from './printer-expanded-panel';
import { PrinterRowItem } from './printer-row-item';
import { UnsavedPrinterChangesModal } from './unsaved-printer-changes-modal';

interface PrinterFleetListProps {
  studioId: string;
  studio?: Studio | null;
  printers: StudioPrinter[];
  devices?: AgentDevice[];
  customSizes?: CustomPaperSize[];
  adminManagedConfig?: boolean;
  loading: boolean;
  updatingId: string | null;
  navGuardRef?: React.MutableRefObject<((run: () => void) => void) | null>;
  onConfigPatch?: (printerId: string, patch: PrinterConfigPatch) => void;
  onPairAgent: () => void;
  onConfirmDuplex?: (printer: StudioPrinter) => void;
  onDeletePrinter?: (printerId: string) => void;
  onRefreshSizes: () => void | Promise<void>;
  isBound?: boolean;
}

export function PrinterFleetList({
  studioId,
  studio,
  printers,
  devices = [],
  customSizes = [],
  adminManagedConfig = false,
  loading,
  updatingId,
  navGuardRef,
  onConfigPatch,
  onPairAgent,
  onConfirmDuplex,
  onDeletePrinter,
  onRefreshSizes,
  isBound = false,
}: PrinterFleetListProps) {
  const expand = usePrinterExpandState();

  useEffect(() => {
    if (!navGuardRef) return;
    navGuardRef.current = expand.guardNavigation;
    return () => {
      navGuardRef.current = null;
    };
  }, [navGuardRef, expand.guardNavigation]);

  const deviceHostMap = new Map(
    devices.filter((d) => d.deviceId && d.hostname).map((d) => [d.deviceId, d.hostname])
  );

  return (
    <>
      {loading ? (
        <div style={{ textAlign: 'center', padding: '32px 0', color: '#64748b' }}>
          Loading connected printers...
        </div>
      ) : printers.length === 0 ? (
        <EmptyPrinterState onPairAgent={onPairAgent} isBound={isBound} />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {printers.map((printer) => {
            const isExpanded = expand.expandedPrinterId === printer.id;
            const resolvedHost =
              printer.deviceHostname ||
              (printer.deviceId ? deviceHostMap.get(printer.deviceId) : undefined);

            return (
              <div key={printer.id}>
                <PrinterRowItem
                  printer={printer}
                  deviceHostname={resolvedHost}
                  customSizes={customSizes}
                  adminManagedConfig={adminManagedConfig}
                  isUpdating={updatingId === printer.id}
                  isExpanded={isExpanded}
                  draftPrintMode={isExpanded ? (expand.draftPrintMode ?? undefined) : undefined}
                  onToggleExpand={expand.requestSelectPrinter}
                  onPrintModeChange={expand.requestChangePrintMode}
                  onConfigPatch={onConfigPatch}
                  onConfirmDuplex={onConfirmDuplex}
                  onDeletePrinter={onDeletePrinter}
                />
                {isExpanded && studio && (
                  <PrinterExpandedPanel
                    studioId={studioId}
                    studio={studio}
                    printer={printer}
                    customSizes={customSizes}
                    adminManagedConfig={adminManagedConfig}
                    draftPrintMode={expand.draftPrintMode}
                    onConfigSaved={onRefreshSizes}
                    onDirtyChange={expand.setHasUnsavedChanges}
                    onCloseAfterSave={expand.closeAfterSave}
                    saveTriggerRef={expand.saveTriggerRef}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}

      <UnsavedPrinterChangesModal
        pendingAction={expand.pendingAction}
        saving={expand.savingSwitch}
        error={expand.switchError}
        onSaveAndSwitch={expand.handleSaveAndProceed}
        onDiscardAndSwitch={expand.handleDiscardAndProceed}
        onCancel={expand.handleCancelSwitch}
      />
    </>
  );
}
