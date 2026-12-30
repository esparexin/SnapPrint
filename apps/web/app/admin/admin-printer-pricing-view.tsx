'use client';

import React, { MutableRefObject, useMemo, useState } from 'react';
import { PlatformStudioOption } from '@snapprint/contracts';
import { FormAlert } from '../components/form';
import { UnsavedChangesModal } from '../components/unsaved-changes-modal';
import { adminRequestKey } from '../../src/admin-requests';
import { browserRequests } from '../../src/request-store';
import type { NavGuardFn } from '../hooks/use-unsaved-changes-guard';
import { AdminPrinterConfigPanel } from './admin-printer-config-panel';
import { AdminPrinterFleetPanel } from './admin-printer-fleet-panel';
import { AdminStudioReportsPanel } from './admin-studio-reports-panel';
import { AdminStudioSelectorBar } from './admin-studio-selector-bar';
import { useAdminPrinterConfig, useAdminStudioOptions } from './use-admin-printer-config';
import { useAdminPrinterDirtyGuard } from './use-admin-printer-dirty-guard';

interface AdminPrinterPricingViewProps {
  studios?: PlatformStudioOption[];
  selectedStudioId: string | null;
  subTab?: 'config' | 'reports';
  onSelectSubTab?: (tab: 'config' | 'reports') => void;
  navGuardRef?: MutableRefObject<NavGuardFn | null>;
  onSelectStudioId: (studioId: string) => void;
}

export function AdminPrinterPricingView({
  studios: providedStudios,
  selectedStudioId,
  subTab: controlledSubTab,
  onSelectSubTab,
  navGuardRef,
  onSelectStudioId,
}: AdminPrinterPricingViewProps) {
  const [studioSearch, setStudioSearch] = useState('');
  const [localSubTab, setLocalSubTab] = useState<'config' | 'reports'>('config');
  const [lastSelectedOption, setLastSelectedOption] = useState<PlatformStudioOption | null>(null);
  const optionsQuery = useAdminStudioOptions(providedStudios === undefined, studioSearch);
  const studios = providedStudios ?? optionsQuery.studios;
  const effectiveStudioId = selectedStudioId || studios[0]?.id || null;
  const subTab = controlledSubTab ?? localSubTab;
  const setSubTab = onSelectSubTab ?? setLocalSubTab;
  const mgr = useAdminPrinterConfig(effectiveStudioId);
  const {
    dirtyPrinterIds,
    registerFormHandle,
    handleDirtyChange,
    guardNavigation,
    modalProps,
    getExpandedIds,
    setStudioExpanded,
  } = useAdminPrinterDirtyGuard(effectiveStudioId, navGuardRef);

  const selectedStudioOption = useMemo(() => {
    const match = studios.find((s) => s.id === effectiveStudioId);
    if (match) return match;
    if (mgr.data?.studio.id === effectiveStudioId) {
      return { ...mgr.data.studio, printerCount: mgr.data.printers.length };
    }
    return lastSelectedOption?.id === effectiveStudioId ? lastSelectedOption : null;
  }, [effectiveStudioId, studios, mgr.data, lastSelectedOption]);

  if (providedStudios === undefined && optionsQuery.initialLoading && studios.length === 0) {
    return <p className="admin-card-subtext">Loading studio list...</p>;
  }
  if (!effectiveStudioId && !studioSearch && studios.length === 0) {
    return <div className="admin-card admin-card--padded">No shops or studios registered yet.</div>;
  }

  const printers = mgr.data?.printers ?? [];
  const expandedIds = getExpandedIds(printers);
  const errMsg = mgr.error ?? optionsQuery.error;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
      <AdminStudioSelectorBar
        studios={studios}
        selectedStudioId={effectiveStudioId || ''}
        selectedStudio={selectedStudioOption}
        searchValue={studioSearch}
        onSearchChange={setStudioSearch}
        totalCount={providedStudios ? providedStudios.length : optionsQuery.total}
        hasMore={providedStudios === undefined && optionsQuery.hasMore}
        onLoadMore={optionsQuery.loadMore}
        optionsError={optionsQuery.error}
        subTab={subTab}
        loading={mgr.loading || optionsQuery.loading}
        onSelectStudio={(id) => {
          const picked = studios.find((s) => s.id === id) ?? null;
          guardNavigation(
            () => (
              picked && setLastSelectedOption(picked), mgr.clearMessages(), onSelectStudioId(id)
            )
          );
        }}
        onSelectSubTab={(t) => guardNavigation(() => setSubTab(t))}
        onRefresh={() =>
          guardNavigation(() => {
            mgr.reload();
            browserRequests.invalidate(adminRequestKey('studio-options'));
            if (effectiveStudioId && subTab === 'reports')
              browserRequests.invalidate(adminRequestKey('reports', effectiveStudioId));
          })
        }
      />

      <FormAlert variant="error" message={errMsg} />
      <FormAlert variant="success" message={mgr.notice} />
      {mgr.loading && !mgr.data ? (
        <p className="admin-card-subtext">Loading studio printer configuration...</p>
      ) : subTab === 'config' && mgr.data ? (
        <AdminPrinterFleetPanel
          printers={printers}
          onlineDevices={mgr.data.devices.filter((d) => d.isOnline).length}
          totalDevices={mgr.data.devices.length}
          expandedPrinterIds={expandedIds}
          dirtyPrinterIds={dirtyPrinterIds}
          onTogglePrinter={(id) =>
            setStudioExpanded(
              expandedIds.includes(id) ? expandedIds.filter((x) => x !== id) : [...expandedIds, id]
            )
          }
          onExpandAll={() => setStudioExpanded(printers.map((p) => p.id))}
          onCollapseAll={() => setStudioExpanded([])}
          renderPrinterConfig={(printer) => (
            <AdminPrinterConfigPanel
              key={printer.id}
              printer={printer}
              studioDefaultRates={mgr.data?.studio.printRates}
              saving={mgr.saving}
              registerFormHandle={registerFormHandle}
              onDirtyChange={handleDirtyChange}
              onSave={mgr.updatePrinter}
              onCreateCustomSize={mgr.createCustomSize}
              onToggleCustomSize={mgr.toggleCustomSize}
              onDeleteCustomSize={mgr.deleteCustomSize}
            />
          )}
        />
      ) : (
        <AdminStudioReportsPanel key={effectiveStudioId} studioId={effectiveStudioId} />
      )}
      <UnsavedChangesModal {...modalProps} />
    </div>
  );
}
