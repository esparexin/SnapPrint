'use client';

import React, { MutableRefObject, useRef, useState } from 'react';
import { PlatformStudioItem } from '@snapprint/contracts';
import { FormAlert } from '../components/form';
import type { NavGuardFn } from '../hooks/use-unsaved-changes-guard';
import { adminRequestKey } from '../../src/admin-requests';
import { browserRequests } from '../../src/request-store';
import { AdminPrinterConfigPanel } from './admin-printer-config-panel';
import { AdminPrinterFleetPanel } from './admin-printer-fleet-panel';
import { AdminStudioReportsPanel } from './admin-studio-reports-panel';
import { AdminStudioSelectorBar } from './admin-studio-selector-bar';
import { useAdminPrinterConfig } from './use-admin-printer-config';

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
      <div className="admin-card admin-card--padded" style={{ color: 'var(--color-muted)' }}>
        No shops or studios registered yet.
      </div>
    );
  }

  const activePrinter =
    mgr.data?.printers.find((p) => p.id === mgr.selectedPrinterId) || mgr.data?.printers[0] || null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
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
        <div
          className="admin-subpanel"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '0.5rem',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '0.8125rem',
            color: '#334155',
          }}
        >
          <div>
            <strong>{mgr.data.studio.name}</strong> &middot; Devices:{' '}
            {mgr.data.devices.filter((d) => d.isOnline).length}/{mgr.data.devices.length} online
          </div>
        </div>
      )}

      <FormAlert variant="error" message={mgr.error} />
      <FormAlert variant="success" message={mgr.notice} />

      {mgr.loading && !mgr.data ? (
        <p style={{ fontSize: '0.875rem', color: 'var(--color-muted)', margin: 0 }}>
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
