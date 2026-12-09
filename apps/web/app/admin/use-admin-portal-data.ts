'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  PlatformAuditEntry,
  PlatformMetricsResponse,
  PlatformStudioItem,
  PlatformUserItem,
  StudioStatus,
} from '@snapprint/contracts';
import * as adminClient from '../../src/platform-admin-client';
import type { TabNavGuardRef } from '../hooks/tab-route-store';
import { AdminTabType, getTabFetchRequirements } from './admin-tab-route';
import { useAdminTabRoute } from './use-admin-tab-route';

export { getTabFetchRequirements };

export function useAdminPortalData(navGuardRef?: TabNavGuardRef) {
  const { activeTab, setActiveTab } = useAdminTabRoute(navGuardRef);
  const [metrics, setMetrics] = useState<PlatformMetricsResponse | null>(null);
  const [studios, setStudios] = useState<PlatformStudioItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<PlatformAuditEntry[]>([]);
  const [users, setUsers] = useState<PlatformUserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedStudio, setSelectedStudio] = useState<PlatformStudioItem | null>(null);
  const [inspectStudio, setInspectStudio] = useState<PlatformStudioItem | null>(null);
  const [overrideSubStudio, setOverrideSubStudio] = useState<PlatformStudioItem | null>(null);
  const [showCreateAdmin, setShowCreateAdmin] = useState(false);
  const [togglingUserId, setTogglingUserId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [printerConfigStudioId, setPrinterConfigStudioId] = useState<string | null>(null);
  const loadedTabsRef = useRef<Set<AdminTabType>>(new Set());

  const loadDataForTab = useCallback(
    async (tab: AdminTabType, stFilter?: StudioStatus, scFilter?: string) => {
      setLoading(true);
      setError(null);
      try {
        const req = getTabFetchRequirements(tab);
        const tasks: Promise<unknown>[] = [];
        if (req.needsMetrics) tasks.push(adminClient.getPlatformMetrics().then(setMetrics));
        if (req.needsStudios) {
          const query = tab === 'overview' ? { status: stFilter, search: scFilter } : {};
          tasks.push(adminClient.listPlatformStudios(query).then((r) => setStudios(r.studios)));
        }
        if (req.needsAudit)
          tasks.push(adminClient.listPlatformAuditLogs(50).then((r) => setAuditLogs(r.auditLogs)));
        if (req.needsUsers)
          tasks.push(adminClient.listPlatformUsers(50).then((r) => setUsers(r.users)));
        await Promise.all(tasks);
        loadedTabsRef.current.add(tab);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Failed to fetch platform administration data'
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const loadData = useCallback(
    (stFilter?: StudioStatus, scFilter?: string) => {
      const effectiveStatus =
        stFilter ?? (statusFilter === 'all' ? undefined : (statusFilter as StudioStatus));
      const effectiveSearch = scFilter !== undefined ? scFilter : searchTerm || undefined;
      return loadDataForTab(activeTab, effectiveStatus, effectiveSearch);
    },
    [activeTab, loadDataForTab, statusFilter, searchTerm]
  );

  useEffect(() => {
    if (!loadedTabsRef.current.has(activeTab)) {
      void loadDataForTab(
        activeTab,
        activeTab === 'overview' && statusFilter !== 'all'
          ? (statusFilter as StudioStatus)
          : undefined,
        activeTab === 'overview' ? searchTerm || undefined : undefined
      );
    }
  }, [activeTab, loadDataForTab, statusFilter, searchTerm]);

  const handleToggleStatus = async (userId: string, targetStatus: 'active' | 'suspended') => {
    setTogglingUserId(userId);
    setError(null);
    try {
      await adminClient.updatePlatformUserStatus(userId, targetStatus);
      await loadDataForTab('users');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update user status');
    } finally {
      setTogglingUserId(null);
    }
  };

  const handleDirectoryFilter = (nextStatus: string, nextSearch: string) => {
    setStatusFilter(nextStatus || 'all');
    setSearchTerm(nextSearch);
    const apiStatus =
      !nextStatus || nextStatus === 'all' ? undefined : (nextStatus as StudioStatus);
    void loadDataForTab('overview', apiStatus, nextSearch.trim() || undefined);
  };

  const handleKpiFilter = (flt: StudioStatus | 'all') => handleDirectoryFilter(flt, searchTerm);

  const openPrinterConfig = (studioId: string) => {
    setPrinterConfigStudioId(studioId);
    setActiveTab('printers_pricing');
  };

  return {
    activeTab,
    setActiveTab,
    metrics,
    studios,
    auditLogs,
    users,
    loading,
    error,
    selectedStudio,
    setSelectedStudio,
    inspectStudio,
    setInspectStudio,
    overrideSubStudio,
    setOverrideSubStudio,
    showCreateAdmin,
    setShowCreateAdmin,
    togglingUserId,
    statusFilter,
    searchTerm,
    loadData,
    handleToggleStatus,
    handleDirectoryFilter,
    handleKpiFilter,
    printerConfigStudioId,
    setPrinterConfigStudioId,
    openPrinterConfig,
  };
}
