'use client';

import { useState } from 'react';
import { PlatformStudioItem, StudioStatus } from '@snapprint/contracts';
import { ADMIN_STALE_MS, adminRequestKey } from '../../src/admin-requests';
import * as adminClient from '../../src/platform-admin-client';
import { browserRequests } from '../../src/request-store';
import type { TabNavGuardRef } from '../hooks/tab-route-store';
import { useServerRequest } from '../hooks/use-server-request';
import { getTabFetchRequirements } from './admin-tab-route';
import { useAdminAudit } from './use-admin-audit';
import { useAdminDirectory } from './use-admin-directory';
import { useAdminTabRoute } from './use-admin-tab-route';
import { useAdminUsers } from './use-admin-users';

export { getTabFetchRequirements };

export function useAdminPortalData(navGuardRef?: TabNavGuardRef) {
  const { activeTab, setActiveTab } = useAdminTabRoute(navGuardRef);
  const [selectedStudio, setSelectedStudio] = useState<PlatformStudioItem | null>(null);
  const [inspectStudio, setInspectStudio] = useState<PlatformStudioItem | null>(null);
  const [overrideSubStudio, setOverrideSubStudio] = useState<PlatformStudioItem | null>(null);
  const [showCreateAdmin, setShowCreateAdmin] = useState(false);
  const [printerConfigStudioId, setPrinterConfigStudioId] = useState<string | null>(null);
  const req = getTabFetchRequirements(activeTab);
  const directory = useAdminDirectory(activeTab, req.needsStudios);
  const usersState = useAdminUsers(req.needsUsers);
  const auditState = useAdminAudit(req.needsAudit);
  const metrics = useServerRequest(
    req.needsMetrics ? adminRequestKey('metrics') : null,
    (signal) => adminClient.getPlatformMetrics(fetch, signal),
    { staleMs: ADMIN_STALE_MS }
  );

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
    setPrinterConfigStudioId(studioId);
    setActiveTab('printers_pricing');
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
    handleKpiFilter: (status: StudioStatus | 'all') =>
      directory.handleDirectoryFilter(status, directory.searchTerm),
    printerConfigStudioId,
    setPrinterConfigStudioId,
    openPrinterConfig,
  };
}
