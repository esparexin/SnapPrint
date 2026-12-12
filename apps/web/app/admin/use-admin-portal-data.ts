'use client';

import { useState } from 'react';
import { PlatformStudioItem, StudioStatus } from '@snapprint/contracts';
import * as adminClient from '../../src/platform-admin-client';
import type { TabNavGuardRef } from '../hooks/tab-route-store';
import { getTabFetchRequirements } from './admin-tab-route';
import { useAdminTabRoute } from './use-admin-tab-route';

import { adminRequestKey, ADMIN_STALE_MS } from '../../src/admin-requests';
import { browserRequests } from '../../src/request-store';
import { useServerRequest } from '../hooks/use-server-request';
import { useAdminDirectory } from './use-admin-directory';

export { getTabFetchRequirements };

export function useAdminPortalData(navGuardRef?: TabNavGuardRef) {
  const { activeTab, setActiveTab } = useAdminTabRoute(navGuardRef);
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedStudio, setSelectedStudio] = useState<PlatformStudioItem | null>(null);
  const [inspectStudio, setInspectStudio] = useState<PlatformStudioItem | null>(null);
  const [overrideSubStudio, setOverrideSubStudio] = useState<PlatformStudioItem | null>(null);
  const [showCreateAdmin, setShowCreateAdmin] = useState(false);
  const [togglingUserId, setTogglingUserId] = useState<string | null>(null);
  const [printerConfigStudioId, setPrinterConfigStudioId] = useState<string | null>(null);
  const req = getTabFetchRequirements(activeTab);
  const directory = useAdminDirectory(activeTab, req.needsStudios);
  const policy = { staleMs: ADMIN_STALE_MS };
  const metrics = useServerRequest(
    req.needsMetrics ? adminRequestKey('metrics') : null,
    (signal) => adminClient.getPlatformMetrics(fetch, signal),
    policy
  );
  const audit = useServerRequest(
    req.needsAudit ? adminRequestKey('audit', 50) : null,
    (signal) => adminClient.listPlatformAuditLogs(50, fetch, signal),
    policy
  );
  const users = useServerRequest(
    req.needsUsers ? adminRequestKey('users', 50) : null,
    (signal) => adminClient.listPlatformUsers(50, fetch, signal),
    policy
  );

  const loadData = () => {
    setActionError(null);
    if (req.needsMetrics) browserRequests.invalidate(adminRequestKey('metrics'));
    if (req.needsStudios) browserRequests.invalidate(adminRequestKey('studios'));
    if (req.needsUsers) browserRequests.invalidate(adminRequestKey('users'));
    if (req.needsAudit) browserRequests.invalidate(adminRequestKey('audit'));
    if (activeTab === 'deleted_users') browserRequests.invalidate(adminRequestKey('deleted-users'));
    if (activeTab === 'plans' || activeTab === 'subscriptions') {
      browserRequests.invalidate(adminRequestKey('plans'));
    }
    if (activeTab === 'printers_pricing') {
      browserRequests.invalidate(adminRequestKey('printers'));
      browserRequests.invalidate(adminRequestKey('reports'));
    }
  };

  const handleToggleStatus = async (userId: string, targetStatus: 'active' | 'suspended') => {
    setTogglingUserId(userId);
    setActionError(null);
    try {
      await adminClient.updatePlatformUserStatus(userId, targetStatus);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update user status');
    } finally {
      setTogglingUserId(null);
    }
  };

  const openPrinterConfig = (studioId: string) => {
    setPrinterConfigStudioId(studioId);
    setActiveTab('printers_pricing');
  };

  const readError = metrics.error ?? directory.error ?? audit.error ?? users.error;
  return {
    activeTab,
    setActiveTab,
    ...directory,
    metrics: metrics.data ?? null,
    auditLogs: audit.data?.auditLogs ?? [],
    users: users.data?.users ?? [],
    loading: directory.loading || metrics.loading || audit.loading || users.loading,
    error: actionError ?? (readError instanceof Error ? readError.message : null),
    selectedStudio,
    setSelectedStudio,
    inspectStudio,
    setInspectStudio,
    overrideSubStudio,
    setOverrideSubStudio,
    showCreateAdmin,
    setShowCreateAdmin,
    togglingUserId,
    loadData,
    handleToggleStatus,
    handleKpiFilter: (status: StudioStatus | 'all') =>
      directory.handleDirectoryFilter(status, directory.searchTerm),
    printerConfigStudioId,
    setPrinterConfigStudioId,
    openPrinterConfig,
  };
}
