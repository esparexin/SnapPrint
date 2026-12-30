'use client';

import { useState } from 'react';
import { PlatformDirectoryStatusFilter, PlatformStudioItem } from '@snapprint/contracts';
import { ADMIN_RETAIN_MS, ADMIN_STALE_MS, adminRequestKey } from '../../src/admin-requests';
import * as adminClient from '../../src/platform-admin-client';
import { browserRequests } from '../../src/request-store';
import type { TabNavGuardRef } from '../hooks/tab-route-store';
import { useServerRequest } from '../hooks/use-server-request';
import {
  AdminTabType,
  getTabFetchRequirements,
  readAdminUrlParam,
  syncAdminUrlParams,
} from './admin-tab-route';
import { useAdminAudit } from './use-admin-audit';
import { useAdminDirectory } from './use-admin-directory';
import { useAdminTabRoute } from './use-admin-tab-route';
import { useAdminUsers } from './use-admin-users';

export { getTabFetchRequirements };

export function useAdminPortalData(navGuardRef?: TabNavGuardRef) {
  const { activeTab, setActiveTab: pushTab } = useAdminTabRoute(navGuardRef);
  const [selectedStudio, setSelectedStudio] = useState<PlatformStudioItem | null>(null);
  const [inspectStudio, setInspectStudio] = useState<PlatformStudioItem | null>(null);
  const [overrideSubStudio, setOverrideSubStudio] = useState<PlatformStudioItem | null>(null);
  const [showCreateAdmin, setShowCreateAdmin] = useState(false);
  const [printerConfigStudioId, setPrinterConfigStudioIdState] = useState<string | null>(() =>
    readAdminUrlParam('studioId')
  );
  const [printerSubTab, setPrinterSubTabState] = useState<'config' | 'reports'>(() =>
    readAdminUrlParam('subTab') === 'reports' ? 'reports' : 'config'
  );
  const req = getTabFetchRequirements(activeTab);
  const directory = useAdminDirectory(activeTab, req.needsStudios);
  const usersState = useAdminUsers(req.needsUsers);
  const auditState = useAdminAudit(req.needsAudit);
  const metrics = useServerRequest(
    req.needsMetrics ? adminRequestKey('metrics') : null,
    (signal) => adminClient.getPlatformMetrics(fetch, signal),
    { staleMs: ADMIN_STALE_MS, retainMs: ADMIN_RETAIN_MS }
  );

  const setActiveTab = (tab: AdminTabType) => {
    pushTab(tab);
    syncAdminUrlParams({
      status:
        tab === 'overview' && directory.statusFilter !== 'all' ? directory.statusFilter : null,
      page: tab === 'overview' && directory.page > 1 ? String(directory.page) : null,
      filter: null,
      studioId: tab === 'printers_pricing' ? printerConfigStudioId : null,
      subTab: tab === 'printers_pricing' && printerSubTab !== 'config' ? printerSubTab : null,
    });
  };

  const setPrinterConfigStudioId = (studioId: string | null) => {
    setPrinterConfigStudioIdState(studioId);
    if (activeTab === 'printers_pricing') syncAdminUrlParams({ studioId });
  };

  const setPrinterSubTab = (subTab: 'config' | 'reports') => {
    setPrinterSubTabState(subTab);
    if (activeTab === 'printers_pricing') {
      syncAdminUrlParams({ subTab: subTab === 'config' ? null : subTab });
    }
  };

  const loadData = () => {
    if (req.needsMetrics) browserRequests.invalidate(adminRequestKey('metrics'));
    if (req.needsStudios) browserRequests.invalidate(adminRequestKey('studios'));
    if (req.needsSubscriptions) browserRequests.invalidate(adminRequestKey('subscriptions'));
    if (req.needsStudioOptions) {
      browserRequests.invalidate(adminRequestKey('studio-options'));
      browserRequests.invalidate(adminRequestKey('printers'));
      browserRequests.invalidate(adminRequestKey('reports'));
    }
    if (req.needsUsers) browserRequests.invalidate(adminRequestKey('users'));
    if (req.needsAudit) browserRequests.invalidate(adminRequestKey('audit'));
    if (activeTab === 'deleted_users') browserRequests.invalidate(adminRequestKey('deleted-users'));
    if (activeTab === 'plans' || activeTab === 'subscriptions') {
      browserRequests.invalidate(adminRequestKey('plans'));
    }
  };

  const openPrinterConfig = (studioId: string) => {
    setPrinterConfigStudioIdState(studioId);
    setPrinterSubTabState('config');
    pushTab('printers_pricing');
    syncAdminUrlParams({ status: null, page: null, filter: null, studioId, subTab: null });
  };

  const rawError =
    (metrics.error instanceof Error ? metrics.error.message : null) ??
    (directory.error instanceof Error ? directory.error.message : null) ??
    usersState.error ??
    auditState.error;

  return {
    activeTab,
    setActiveTab,
    ...directory,
    metrics: metrics.data ?? null,
    metricsLoading: metrics.loading,
    directoryLoading: directory.loading,
    usersState,
    auditState,
    loading: directory.loading || metrics.loading || usersState.loading || auditState.loading,
    error: rawError,
    selectedStudio,
    setSelectedStudio,
    inspectStudio,
    setInspectStudio,
    overrideSubStudio,
    setOverrideSubStudio,
    showCreateAdmin,
    setShowCreateAdmin,
    loadData,
    handleKpiFilter: (status: PlatformDirectoryStatusFilter | 'all') =>
      directory.handleDirectoryFilter(status, directory.searchTerm),
    printerConfigStudioId,
    setPrinterConfigStudioId,
    printerSubTab,
    setPrinterSubTab,
    openPrinterConfig,
  };
}
