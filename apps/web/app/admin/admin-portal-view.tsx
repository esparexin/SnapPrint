'use client';

import React, { useRef, useState } from 'react';
import { AuthResponse, User } from '@snapprint/contracts';
import { FormAlert } from '../components/form';
import type { NavGuardFn } from '../hooks/use-unsaved-changes-guard';
import { AdminKpiGrid } from './admin-kpi-grid';
import {
  AdminAuditTable,
  AdminDeletedUsersView,
  AdminPlansView,
  AdminPortalModals,
  AdminPrinterPricingView,
  AdminSubscriptionsView,
  AdminUserTable,
} from './admin-lazy-views';
import { AdminPortalHeader } from './admin-portal-header';
import { AdminShopTable } from './admin-shop-table';
import { useAdminPortalData } from './use-admin-portal-data';

export function AdminPortalView({
  auth,
  onUserUpdated,
  onLogout,
}: {
  auth: AuthResponse;
  onUserUpdated?: (user: User) => void;
  onLogout: () => void;
}) {
  const activeNavGuardRef = useRef<NavGuardFn | null>(null);
  const d = useAdminPortalData(activeNavGuardRef);
  const [showAccountSettings, setShowAccountSettings] = useState(false);
  const guardNav = (run: () => void) =>
    activeNavGuardRef.current ? activeNavGuardRef.current(run) : run();

  return (
    <div className="admin-shell">
      <AdminPortalHeader
        email={auth.user.email}
        activeTab={d.activeTab}
        onSelectTab={(tab) => guardNav(() => d.setActiveTab(tab))}
        onRefresh={() => guardNav(() => void d.loadData())}
        onOpenAccountSettings={() => guardNav(() => setShowAccountSettings(true))}
        onLogout={() => guardNav(onLogout)}
      />
      <main className="portal-container admin-main">
        <FormAlert variant="error" message={d.error} />
        {d.activeTab === 'overview' && (
          <>
            <AdminKpiGrid
              metrics={d.metrics}
              loading={d.metricsLoading}
              selectedFilter={d.statusFilter}
              onSelectFilter={d.handleKpiFilter}
            />
            <AdminShopTable
              studios={d.studios}
              currentPage={d.page}
              totalPages={d.totalPages}
              totalStudios={d.totalStudios}
              onPageChange={d.setPage}
              loading={d.directoryLoading}
              statusFilter={d.statusFilter}
              searchTerm={d.searchTerm}
              onFilterChange={d.handleDirectoryFilter}
              onInspect={d.setInspectStudio}
              onManageStatus={d.setSelectedStudio}
              onManageSubscription={d.setOverrideSubStudio}
              onConfigurePrinters={(s) => guardNav(() => d.openPrinterConfig(s.id))}
            />
          </>
        )}
        {d.activeTab === 'printers_pricing' && (
          <AdminPrinterPricingView
            selectedStudioId={d.printerConfigStudioId}
            subTab={d.printerSubTab}
            onSelectSubTab={d.setPrinterSubTab}
            navGuardRef={activeNavGuardRef}
            onSelectStudioId={d.setPrinterConfigStudioId}
          />
        )}
        {d.activeTab === 'subscriptions' && (
          <AdminSubscriptionsView
            onInspect={d.setInspectStudio}
            onManageSubscription={d.setOverrideSubStudio}
          />
        )}
        {d.activeTab === 'plans' && <AdminPlansView />}
        {d.activeTab === 'users' && (
          <AdminUserTable
            users={d.usersState.users}
            counts={d.usersState.counts}
            scope={d.usersState.scope}
            searchTerm={d.usersState.searchTerm}
            page={d.usersState.page}
            totalPages={d.usersState.totalPages}
            totalUsers={d.usersState.total}
            loading={d.usersState.loading}
            currentUserId={auth.user.id}
            togglingUserId={d.usersState.togglingUserId}
            onScopeChange={d.usersState.setScope}
            onSearchChange={d.usersState.setSearchTerm}
            onPageChange={d.usersState.setPage}
            onOpenCreateAdmin={() => d.setShowCreateAdmin(true)}
            onToggleStatus={d.usersState.handleToggleStatus}
          />
        )}
        {d.activeTab === 'deleted_users' && <AdminDeletedUsersView />}
        {d.activeTab === 'audit' && (
          <AdminAuditTable
            logs={d.auditState.logs}
            loading={d.auditState.loading}
            page={d.auditState.page}
            totalPages={d.auditState.totalPages}
            totalLogs={d.auditState.total}
            searchTerm={d.auditState.searchTerm}
            onSearchChange={d.auditState.setSearchTerm}
            onPageChange={d.auditState.setPage}
          />
        )}
        <AdminPortalModals
          selectedStudio={d.selectedStudio}
          inspectStudio={d.inspectStudio}
          overrideSubStudio={d.overrideSubStudio}
          showCreateAdmin={d.showCreateAdmin}
          showAccountSettings={showAccountSettings}
          currentUser={auth.user}
          onCloseSelected={() => d.setSelectedStudio(null)}
          onCloseInspect={() => d.setInspectStudio(null)}
          onCloseOverrideSub={() => d.setOverrideSubStudio(null)}
          onCloseCreate={() => d.setShowCreateAdmin(false)}
          onCloseAccountSettings={() => setShowAccountSettings(false)}
          onUserUpdated={onUserUpdated}
          onEmailChanged={() => {
            setShowAccountSettings(false);
            if (typeof window !== 'undefined') window.location.replace('/portal');
          }}
          onConfigurePrinters={(studioId) => {
            d.setInspectStudio(null);
            d.openPrinterConfig(studioId);
          }}
        />
      </main>
    </div>
  );
}
