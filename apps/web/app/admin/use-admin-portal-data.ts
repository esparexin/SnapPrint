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
import { AdminTabType } from './admin-portal-header';

export function getTabFetchRequirements(tab: AdminTabType) {
  return {
    needsMetrics: tab === 'overview' || tab === 'studios',
    needsStudios:
      tab === 'overview' ||
      tab === 'studios' ||
      tab === 'subscriptions' ||
      tab === 'printers_pricing',
    needsAudit: tab === 'overview' || tab === 'audit',
    needsUsers: tab === 'users',
  };
}

export function useAdminPortalData() {
  const [activeTab, setActiveTab] = useState<AdminTabType>('overview');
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
        if (req.needsStudios)
          tasks.push(
            adminClient
              .listPlatformStudios({ status: stFilter, search: scFilter })
              .then((r) => setStudios(r.studios))
          );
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
    (stFilter?: StudioStatus, scFilter?: string) => loadDataForTab(activeTab, stFilter, scFilter),
    [activeTab, loadDataForTab]
  );

  useEffect(() => {
    if (!loadedTabsRef.current.has(activeTab)) {
      loadDataForTab(
        activeTab,
        statusFilter === 'all' ? undefined : (statusFilter as StudioStatus),
        searchTerm || undefined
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

  const handleKpiFilter = (flt: StudioStatus | 'all') => {
    setStatusFilter(flt);
    loadDataForTab(activeTab, flt === 'all' ? undefined : flt, searchTerm || undefined);
  };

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
    setStatusFilter,
    searchTerm,
    setSearchTerm,
    loadData,
    handleToggleStatus,
    handleKpiFilter,
    printerConfigStudioId,
    setPrinterConfigStudioId,
    openPrinterConfig,
  };
}
