'use client';

import React, { MutableRefObject, useRef, useState } from 'react';
import { PlatformStudioItem } from '@snapprint/contracts';
import type { NavGuardFn } from '../hooks/use-unsaved-changes-guard';
import { AdminPrinterConfigPanel } from './admin-printer-config-panel';
import { AdminPrinterFleetPanel } from './admin-printer-fleet-panel';
import { adminCardStyle, adminModeBarStyle, adminNoticeStyle } from './admin-printer-styles';
import { AdminStudioReportsPanel } from './admin-studio-reports-panel';
import { AdminStudioSelectorBar } from './admin-studio-selector-bar';
import { useAdminPrinterConfig } from './use-admin-printer-config';

import { adminRequestKey } from '../../src/admin-requests';
import { browserRequests } from '../../src/request-store';

interface AdminPrinterPricingViewProps {
  studios: PlatformStudioItem[];
  selectedStudioId: string | null;
  navGuardRef?: MutableRefObject<NavGuardFn | null>;
  onSelectStudioId: (studioId: string) => void;
}

export function AdminPrinterPricingView({
  studios,
  selectedStudioId,
  navGuardRef,
  onSelectStudioId,
}: AdminPrinterPricingViewProps) {
  const effectiveStudioId = selectedStudioId || studios[0]?.id || null;
  const [subTab, setSubTab] = useState<'config' | 'reports'>('config');
  const localGuardRef = useRef<NavGuardFn | null>(null);
  const activeGuardRef = navGuardRef || localGuardRef;
  const guardAction = (run: () => void) =>
    activeGuardRef.current ? activeGuardRef.current(run) : run();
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
        onSelectStudio={(id) =>
          guardAction(() => {
            mgr.clearMessages();
            onSelectStudioId(id);
          })
        }
        onSelectSubTab={(t) => guardAction(() => setSubTab(t))}
        onRefresh={() =>
          guardAction(() => {
            mgr.reload();
            if (effectiveStudioId && subTab === 'reports') {
              browserRequests.invalidate(adminRequestKey('reports', effectiveStudioId));
            }
          })
        }
      />

      {mgr.data && (
        <div style={adminModeBarStyle}>
          <div style={{ color: '#334155' }}>
            <strong>{mgr.data.studio.name}</strong> &bull; Devices:{' '}
            {mgr.data.devices.filter((d) => d.isOnline).length}/{mgr.data.devices.length} online
          </div>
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
            onSelectPrinter={(id) => guardAction(() => mgr.setSelectedPrinterId(id))}
          />
          {activePrinter && (
            <AdminPrinterConfigPanel
              key={activePrinter.id}
              printer={activePrinter}
              studioDefaultRates={mgr.data.studio.printRates}
              saving={mgr.saving}
              navGuardRef={activeGuardRef}
              onSave={mgr.updatePrinter}
              onCreateCustomSize={mgr.createCustomSize}
              onToggleCustomSize={mgr.toggleCustomSize}
              onDeleteCustomSize={mgr.deleteCustomSize}
            />
          )}
        </>
      ) : (
        <AdminStudioReportsPanel key={effectiveStudioId} studioId={effectiveStudioId} />
      )}
    </div>
  );
}
