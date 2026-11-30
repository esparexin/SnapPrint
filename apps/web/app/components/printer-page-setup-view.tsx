'use client';

import React, { useState } from 'react';
import { AgentDevice, StudioPrinter } from '../../src/printer-client';
import { usePrinterFleetData } from '../hooks/use-printer-fleet-data';
import { portalStyles } from './operator-portal-styles';
import { PrinterFleetFooter } from './printer-fleet-footer';
import { PrinterFleetHeader } from './printer-fleet-header';
import { PrinterFleetTabContent } from './printer-fleet-tab-content';
import { PrinterPageSetupSection } from './printer-page-setup-section';
import { PrinterPageSubModals } from './printer-page-sub-modals';

export interface PrinterPageSetupViewProps {
  studioId: string;
  studioName?: string;
  onClose?: () => void;
  initialTab?: 'printers' | 'workstations' | 'sizes';
}

export function PrinterPageSetupView({
  studioId,
  studioName,
  onClose,
  initialTab,
}: PrinterPageSetupViewProps) {
  const {
    printers,
    devices,
    standardSizes,
    customSizes,
    enabledSizes,
    allowance,
    studio,
    loading,
    error,
    updatingId,
    loadAll,
    handleRoleChange,
    handleDeletePrinter,
    handleDeleteDevice,
  } = usePrinterFleetData(studioId);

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
      <PrinterFleetHeader
        studioId={studioId}
        studioName={studioName}
        allowance={allowance}
        onOpenPairing={() => setShowPairingModal(true)}
        onClose={onClose}
      />
      <div style={{ padding: '16px 20px', overflowY: 'auto', flex: 1 }}>
        {error && (
          <div role="alert" style={portalStyles.alert}>
            {error}
          </div>
        )}
        <PrinterFleetTabContent
          studioId={studioId}
          printers={printers}
          devices={devices}
          standardSizes={standardSizes}
          customSizes={customSizes}
          enabledSizes={enabledSizes}
          loading={loading}
          updatingId={updatingId}
          initialTab={selectedTab || initialTab}
          onRoleChange={handleRoleChange}
          onPairAgent={handlePairOrWorkstation}
          onConfirmDuplex={setPrinterForDuplex}
          onUnbindDevice={setDeviceToUnbind}
          onRefreshSizes={loadAll}
          onDeletePrinter={handleDeletePrinter}
          onDeleteDevice={handleDeleteDevice}
        />
        {!loading && studio && (
          <PrinterPageSetupSection
            studioId={studioId}
            printers={printers}
            studio={studio}
            customSizes={customSizes}
            enabledSizes={enabledSizes}
            onRefresh={loadAll}
          />
        )}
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
