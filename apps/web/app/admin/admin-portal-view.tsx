'use client';

import React, { useRef, useState } from 'react';
import { AuthResponse, User } from '@snapprint/contracts';
import type { NavGuardFn } from '../hooks/use-unsaved-changes-guard';
import { AdminAuditTable } from './admin-audit-table';
import { AdminDeletedUsersView } from './admin-deleted-users-view';
import { AdminKpiGrid } from './admin-kpi-grid';
import { adminLayoutStyles } from './admin-layout-styles';
import { AdminPlansView } from './admin-plans-view';
import { AdminPortalHeader } from './admin-portal-header';
import { AdminPortalModals } from './admin-portal-modals';
import { AdminPrinterPricingView } from './admin-printer-pricing-view';
import { AdminShopTable } from './admin-shop-table';
import { AdminSubscriptionsView } from './admin-subscriptions-view';
import { AdminUserTable } from './admin-user-table';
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
        {d.error && (
          <div role="alert" style={adminLayoutStyles.errorBanner}>
            {d.error}
          </div>
        )}
        {d.activeTab === 'overview' && (
          <>
            <AdminKpiGrid
              metrics={d.metrics}
              loading={d.loading}
              selectedFilter={d.statusFilter}
              onSelectFilter={d.handleKpiFilter}
            />
            <AdminShopTable
              studios={d.studios}
              currentPage={d.page}
              totalPages={d.totalPages}
              totalStudios={d.totalStudios}
              onPageChange={d.setPage}
              loading={d.loading}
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
            studios={d.studios}
            selectedStudioId={d.printerConfigStudioId}
            navGuardRef={activeNavGuardRef}
            onSelectStudioId={d.setPrinterConfigStudioId}
          />
        )}
        {d.activeTab === 'subscriptions' && (
          <AdminSubscriptionsView
            studios={d.studios}
            loading={d.loading}
            onInspect={d.setInspectStudio}
            onManageSubscription={d.setOverrideSubStudio}
          />
        )}
        {d.activeTab === 'plans' && <AdminPlansView />}
        {d.activeTab === 'users' && (
          <AdminUserTable
            users={d.users}
            loading={d.loading}
            currentUserId={auth.user.id}
            togglingUserId={d.togglingUserId}
            onOpenCreateAdmin={() => d.setShowCreateAdmin(true)}
            onToggleStatus={d.handleToggleStatus}
          />
        )}
        {d.activeTab === 'deleted_users' && <AdminDeletedUsersView />}
        {d.activeTab === 'audit' && <AdminAuditTable logs={d.auditLogs} loading={d.loading} />}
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
