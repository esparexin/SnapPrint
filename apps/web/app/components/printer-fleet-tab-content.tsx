'use client';

import React, { useState } from 'react';
import {
  CustomPaperSize,
  PrinterRole,
  StandardPaperSizeDefinition,
  Studio,
} from '@snapprint/contracts';
import { AgentDevice, StudioPrinter } from '../../src/printer-client';
import { CustomPaperSizeSection } from './custom-paper-size-section';
import { fleetTabBarStyle, fleetTabBtnStyle } from './printer-config-styles';
import { PrinterFleetList } from './printer-fleet-list';
import { PrinterPageSetupSection } from './printer-page-setup-section';
import { WorkstationFleetSection } from './workstation-fleet-section';

interface PrinterFleetTabContentProps {
  studioId: string;
  studio?: Studio | null;
  printers: StudioPrinter[];
  devices: AgentDevice[];
  standardSizes: StandardPaperSizeDefinition[];
  customSizes: CustomPaperSize[];
  enabledSizes?: string[];
  adminManagedConfig?: boolean;
  loading: boolean;
  updatingId: string | null;
  initialTab?: 'printers' | 'workstations' | 'sizes';
  onRoleChange: (printerId: string, role: PrinterRole) => void;
  onPairAgent: () => void;
  onConfirmDuplex: (printer: StudioPrinter) => void;
  onUnbindDevice: (device: AgentDevice) => void;
  onRefreshSizes: () => void;
  onDeletePrinter?: (printerId: string) => void;
  onDeleteDevice?: (deviceId: string) => void;
}

export function PrinterFleetTabContent({
  studioId,
  studio,
  printers,
  devices,
  standardSizes,
  customSizes,
  enabledSizes,
  adminManagedConfig = false,
  loading,
  updatingId,
  initialTab = 'printers',
  onRoleChange,
  onPairAgent,
  onConfirmDuplex,
  onUnbindDevice,
  onRefreshSizes,
  onDeletePrinter,
  onDeleteDevice,
}: PrinterFleetTabContentProps) {
  const [tab, setTab] = useState<'printers' | 'workstations' | 'sizes'>(initialTab);

  React.useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  return (
    <div>
      <div style={fleetTabBarStyle}>
        <button
          type="button"
          onClick={() => setTab('printers')}
          style={fleetTabBtnStyle(tab === 'printers')}
        >
          Printers ({printers.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('workstations')}
          style={fleetTabBtnStyle(tab === 'workstations')}
        >
          Computers ({devices.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('sizes')}
          style={fleetTabBtnStyle(tab === 'sizes')}
        >
          Paper Sizes ({standardSizes.length + customSizes.length})
        </button>
      </div>

      {tab === 'printers' && (
        <>
          <PrinterFleetList
            printers={printers}
            customSizes={customSizes}
            adminManagedConfig={adminManagedConfig}
            loading={loading}
            updatingId={updatingId}
            onRoleChange={onRoleChange}
            onPairAgent={onPairAgent}
            onConfirmDuplex={onConfirmDuplex}
            onDeletePrinter={onDeletePrinter}
            isBound={devices.some((d) => d.status === 'active')}
          />
          {!loading && printers.length > 0 && studio && (
            <PrinterPageSetupSection
              studioId={studioId}
              printers={printers}
              studio={studio}
              customSizes={customSizes}
              enabledSizes={enabledSizes}
              adminManagedConfig={adminManagedConfig}
              onRefresh={onRefreshSizes}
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

      {tab === 'sizes' && (
        <CustomPaperSizeSection
          studioId={studioId}
          printers={printers}
          standardSizes={standardSizes}
          customSizes={customSizes}
          enabledSizes={enabledSizes}
          adminManagedConfig={adminManagedConfig}
          onRefreshSizes={onRefreshSizes}
        />
      )}
    </div>
  );
}
