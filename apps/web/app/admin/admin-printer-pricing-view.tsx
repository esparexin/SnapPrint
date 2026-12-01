'use client';

import React, { useState } from 'react';
import { PlatformStudioItem } from '@snapprint/contracts';
import { AdminPrinterConfigPanel } from './admin-printer-config-panel';
import { AdminPrinterFleetPanel } from './admin-printer-fleet-panel';
import { adminCardStyle, adminNoticeStyle, adminTabBtn } from './admin-printer-styles';
import { AdminStudioReportsPanel } from './admin-studio-reports-panel';
import { AdminStudioSelectorBar } from './admin-studio-selector-bar';
import { useAdminPrinterConfig } from './use-admin-printer-config';

interface AdminPrinterPricingViewProps {
  studios: PlatformStudioItem[];
  selectedStudioId: string | null;
  onSelectStudioId: (studioId: string) => void;
}

export function AdminPrinterPricingView({
  studios,
  selectedStudioId,
  onSelectStudioId,
}: AdminPrinterPricingViewProps) {
  const effectiveStudioId = selectedStudioId || studios[0]?.id || null;
  const [subTab, setSubTab] = useState<'config' | 'reports'>('config');
  const mgr = useAdminPrinterConfig(effectiveStudioId);

  if (studios.length === 0) {
    return (
      <div style={{ ...adminCardStyle, color: '#64748b' }}>No shops or studios registered yet.</div>
    );
  }

  const activePrinter =
    mgr.data?.printers.find((p) => p.id === mgr.selectedPrinterId) || mgr.data?.printers[0] || null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <AdminStudioSelectorBar
        studios={studios}
        selectedStudioId={effectiveStudioId || ''}
        subTab={subTab}
        loading={mgr.loading}
        onSelectStudio={(id) => {
          mgr.clearMessages();
          onSelectStudioId(id);
        }}
        onSelectSubTab={setSubTab}
        onRefresh={mgr.reload}
      />

      {mgr.data && (
        <div
          style={{
            backgroundColor: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '8px',
            padding: '10px 14px',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '12px',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '0.8125rem',
          }}
        >
          <div style={{ color: '#334155' }}>
            <strong>{mgr.data.studio.name}</strong> &bull; Mode:{' '}
            <strong>
              {mgr.data.studio.adminManagedConfig ? 'Admin-Controlled SSOT' : 'Operator Editable'}
            </strong>{' '}
            &bull; Devices: {mgr.data.devices.filter((d) => d.isOnline).length}/
            {mgr.data.devices.length} online
          </div>
          <button
            type="button"
            disabled={mgr.saving}
            onClick={() =>
              mgr.updatePrintSettings({
                adminManagedConfig: !mgr.data!.studio.adminManagedConfig,
              })
            }
            style={adminTabBtn(false)}
          >
            {mgr.data.studio.adminManagedConfig
              ? 'Lock Active (Allow Operator Edits)'
              : 'Enable Strict Admin Lock'}
          </button>
        </div>
      )}

      {mgr.error && (
        <div role="alert" style={adminNoticeStyle('error')}>
          {mgr.error}
        </div>
      )}
      {mgr.notice && (
        <div role="status" style={adminNoticeStyle('success')}>
          {mgr.notice}
        </div>
      )}

      {mgr.loading && !mgr.data ? (
        <p style={{ fontSize: '0.875rem', color: '#64748b' }}>
          Loading studio printer configuration...
        </p>
      ) : subTab === 'config' && mgr.data ? (
        <>
          <AdminPrinterFleetPanel
            printers={mgr.data.printers}
            selectedPrinterId={activePrinter?.id || ''}
            saving={mgr.saving}
            onSelectPrinter={mgr.setSelectedPrinterId}
            onCreatePrinter={mgr.createPrinter}
          />
          {activePrinter && (
            <AdminPrinterConfigPanel
              key={`${activePrinter.id}-${activePrinter.supportedPaperSizes.join(',')}-${activePrinter.customPaperSizes.length}`}
              printer={activePrinter}
              studioDefaultRates={mgr.data.studio.printRates}
              saving={mgr.saving}
              onSave={mgr.updatePrinter}
              onDelete={mgr.deletePrinter}
              onCreateCustomSize={mgr.createCustomSize}
              onToggleCustomSize={mgr.toggleCustomSize}
              onDeleteCustomSize={mgr.deleteCustomSize}
            />
          )}
        </>
      ) : (
        <AdminStudioReportsPanel
          report={mgr.report}
          orders={mgr.orders}
          jobs={mgr.jobs}
          onLoadOrdersPage={(skip) => mgr.loadOrdersPage(skip)}
          onLoadJobsPage={(skip) => mgr.loadJobsPage(skip)}
        />
      )}
    </div>
  );
}
