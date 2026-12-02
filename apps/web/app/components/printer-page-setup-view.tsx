'use client';

import React, { useState } from 'react';
import { Studio } from '@snapprint/contracts';
import { AgentDevice, StudioPrinter } from '../../src/printer-client';
import { usePrinterFleetData } from '../hooks/use-printer-fleet-data';
import { portalStyles } from './operator-portal-styles';
import { PrinterFleetFooter } from './printer-fleet-footer';
import { PrinterFleetTabContent } from './printer-fleet-tab-content';
import { PrinterPageSubModals } from './printer-page-sub-modals';

export interface PrinterPageSetupViewProps {
  studioId: string;
  studioName?: string;
  studio?: Studio | null;
  onClose?: () => void;
  initialTab?: 'printers' | 'workstations';
  navGuardRef?: React.MutableRefObject<((run: () => void) => void) | null>;
}

export function PrinterPageSetupView({
  studioId,
  studioName,
  studio: initialStudio,
  onClose,
  initialTab,
  navGuardRef,
}: PrinterPageSetupViewProps) {
  const {
    printers,
    devices,
    customSizes,
    enabledSizes,
    studio,
    adminManagedConfig,
    loading,
    error,
    updatingId,
    loadAll,
    handleStatusChange,
    handleDeletePrinter,
    handleDeleteDevice,
  } = usePrinterFleetData(studioId, initialStudio);

  const [showPairingModal, setShowPairingModal] = useState(false);
  const [selectedTab, setSelectedTab] = useState(initialTab);
  const [printerForDuplex, setPrinterForDuplex] = useState<StudioPrinter | null>(null);
  const [deviceToUnbind, setDeviceToUnbind] = useState<AgentDevice | null>(null);

  const hasActivePc = devices.some((d) => d.status === 'active');
  const handlePairOrWorkstation = () => {
    if (hasActivePc) setSelectedTab('workstations');
    else setShowPairingModal(true);
  };

  return (
    <div className="portal-section-card" style={{ display: 'flex', flexDirection: 'column' }}>
      {onClose && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '12px 16px 0' }}>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="dialog-close-btn"
            style={{
              padding: '6px 12px',
              backgroundColor: 'transparent',
              border: 'none',
              fontSize: '1rem',
              fontWeight: 600,
              color: '#64748b',
              cursor: 'pointer',
            }}
          >
            ✕
          </button>
        </div>
      )}
      <div style={{ padding: '16px 20px', overflowY: 'auto', flex: 1 }}>
        {error && (
          <div role="alert" style={portalStyles.alert}>
            {error}
          </div>
        )}
        <PrinterFleetTabContent
          studioId={studioId}
          studio={studio}
          printers={printers}
          devices={devices}
          customSizes={customSizes}
          enabledSizes={enabledSizes}
          adminManagedConfig={adminManagedConfig}
          loading={loading}
          updatingId={updatingId}
          initialTab={selectedTab || initialTab}
          navGuardRef={navGuardRef}
          onStatusChange={handleStatusChange}
          onPairAgent={handlePairOrWorkstation}
          onConfirmDuplex={setPrinterForDuplex}
          onUnbindDevice={setDeviceToUnbind}
          onRefreshSizes={loadAll}
          onDeletePrinter={handleDeletePrinter}
          onDeleteDevice={handleDeleteDevice}
        />
      </div>
      <PrinterFleetFooter loading={loading} onRefresh={loadAll} onClose={onClose} />
      <PrinterPageSubModals
        studioId={studioId}
        studioName={studioName}
        showPairingModal={showPairingModal}
        onClosePairing={() => setShowPairingModal(false)}
        printerForDuplex={printerForDuplex}
        onCloseDuplex={() => setPrinterForDuplex(null)}
        deviceToUnbind={deviceToUnbind}
        onCloseUnbind={() => setDeviceToUnbind(null)}
        onRefresh={loadAll}
      />
    </div>
  );
}
