'use client';

import React, { useRef, useState } from 'react';
import { CustomPaperSize, Studio } from '@snapprint/contracts';
import { AgentDevice, StudioPrinter } from '../../src/printer-client';
import { PrinterConfigPatch } from '../hooks/use-printer-fleet-data';
import { fleetTabBarStyle, fleetTabBtnStyle } from './printer-config-styles';
import { PrinterFleetList } from './printer-fleet-list';
import { StudioDefaultRatesSection } from './studio-default-rates-section';
import { WorkstationFleetSection } from './workstation-fleet-section';

interface PrinterFleetTabContentProps {
  studioId: string;
  studio?: Studio | null;
  printers: StudioPrinter[];
  devices: AgentDevice[];
  customSizes: CustomPaperSize[];
  enabledSizes?: string[];
  adminManagedConfig?: boolean;
  loading: boolean;
  updatingId: string | null;
  initialTab?: 'printers' | 'workstations';
  navGuardRef?: React.MutableRefObject<((run: () => void) => void) | null>;
  onConfigPatch?: (printerId: string, patch: PrinterConfigPatch) => void;
  onPairAgent: () => void;
  onConfirmDuplex: (printer: StudioPrinter) => void;
  onUnbindDevice: (device: AgentDevice) => void;
  onRefreshSizes: () => void | Promise<void>;
  onDeletePrinter?: (printerId: string) => void;
  onDeleteDevice?: (deviceId: string) => void;
}

export function PrinterFleetTabContent({
  studioId,
  studio,
  printers,
  devices,
  customSizes,
  enabledSizes,
  adminManagedConfig = false,
  loading,
  updatingId,
  initialTab = 'printers',
  navGuardRef,
  onConfigPatch,
  onPairAgent,
  onConfirmDuplex,
  onUnbindDevice,
  onRefreshSizes,
  onDeletePrinter,
  onDeleteDevice,
}: PrinterFleetTabContentProps) {
  const [tab, setTab] = useState<'printers' | 'workstations'>(initialTab);
  const localGuardRef = useRef<((run: () => void) => void) | null>(null);
  const activeGuardRef = navGuardRef || localGuardRef;

  React.useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  const handleSwitchTab = (next: 'printers' | 'workstations') => {
    if (tab === next) return;
    if (tab === 'printers' && activeGuardRef.current) {
      activeGuardRef.current(() => setTab(next));
      return;
    }
    setTab(next);
  };

  return (
    <div>
      <div style={fleetTabBarStyle}>
        <button
          type="button"
          onClick={() => handleSwitchTab('printers')}
          style={fleetTabBtnStyle(tab === 'printers')}
        >
          Printers ({printers.length})
        </button>
        <button
          type="button"
          onClick={() => handleSwitchTab('workstations')}
          style={fleetTabBtnStyle(tab === 'workstations')}
        >
          Computers ({devices.length})
        </button>
      </div>

      {tab === 'printers' && (
        <>
          <PrinterFleetList
            studioId={studioId}
            studio={studio}
            printers={printers}
            devices={devices}
            customSizes={customSizes}
            adminManagedConfig={adminManagedConfig}
            loading={loading}
            updatingId={updatingId}
            navGuardRef={printers.length > 0 ? activeGuardRef : undefined}
            onConfigPatch={onConfigPatch}
            onPairAgent={onPairAgent}
            onConfirmDuplex={onConfirmDuplex}
            onDeletePrinter={onDeletePrinter}
            onRefreshSizes={onRefreshSizes}
            isBound={devices.some((d) => d.status === 'active')}
          />
          {!loading && printers.length === 0 && studio && (
            <StudioDefaultRatesSection
              studioId={studioId}
              studio={studio}
              customSizes={customSizes}
              enabledSizes={enabledSizes}
              navGuardRef={activeGuardRef}
              onSaved={onRefreshSizes}
            />
          )}
        </>
      )}

      {tab === 'workstations' && (
        <WorkstationFleetSection
          devices={devices}
          loading={loading}
          onUnbindDevice={onUnbindDevice}
          onPairAgent={onPairAgent}
          onDeleteDevice={onDeleteDevice}
        />
      )}
    </div>
  );
}
