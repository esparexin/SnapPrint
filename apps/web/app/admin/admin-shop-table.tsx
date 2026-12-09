'use client';

import React, { useState } from 'react';
import { PlatformStudioItem } from '@snapprint/contracts';
import { AdminShopTableRow } from './admin-shop-table-row';
import { AdminTablePagination } from './admin-table-pagination';
import { adminTableStyles } from './admin-table-styles';

export interface AdminShopTableProps {
  studios: PlatformStudioItem[];
  loading: boolean;
  onInspect: (studio: PlatformStudioItem) => void;
  onManageStatus: (studio: PlatformStudioItem) => void;
  onManageSubscription?: (studio: PlatformStudioItem) => void;
  onConfigurePrinters?: (studio: PlatformStudioItem) => void;
  onFilterChange: (status: string, search: string) => void;
  statusFilter?: string;
  searchTerm?: string;
}

export function AdminShopTable({
  studios,
  loading,
  onInspect,
  onManageStatus,
  onManageSubscription,
  onConfigurePrinters,
  onFilterChange,
  statusFilter = 'all',
  searchTerm = '',
}: AdminShopTableProps) {
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(studios.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const displayedStudios = studios.slice((safePage - 1) * pageSize, safePage * pageSize);

  const onSearch = (val: string) => {
    setCurrentPage(1);
    onFilterChange(statusFilter, val);
  };

  const onStatus = (val: string) => {
    setCurrentPage(1);
    onFilterChange(val, searchTerm);
  };

  return (
    <section aria-label="Tenants Directory" className="admin-card">
      <div className="admin-card-header">
        <div>
          <h2 className="admin-card-title">Tenants Directory</h2>
          <p className="admin-card-subtext">
            Registered print studios, subscriptions, and operational status
          </p>
        </div>
        <div className="admin-filter-row">
          <input
            type="search"
            aria-label="Search studios by name, slug, or owner"
            placeholder="Search by name, slug, or owner..."
            value={searchTerm}
            onChange={(e) => onSearch(e.target.value)}
            style={adminTableStyles.searchInput}
          />
          <select
            aria-label="Filter studios by status"
            value={statusFilter}
            onChange={(e) => onStatus(e.target.value)}
            style={adminTableStyles.input}
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="onboarding">Onboarding</option>
            <option value="pending_review">Pending Review</option>
            <option value="suspended">Suspended</option>
            <option value="closed">Closed</option>
          </select>
        </div>
      </div>

      <div className="admin-table-wrap">
        <table style={adminTableStyles.table}>
          <thead style={adminTableStyles.thead}>
            <tr>
              <th style={adminTableStyles.th}>Studio Name</th>
              <th style={adminTableStyles.th}>Identifier / Slug</th>
              <th style={adminTableStyles.th}>Status</th>
              <th style={adminTableStyles.th}>Subscription</th>
              <th style={adminTableStyles.th}>Printers &amp; Payments</th>
              <th style={adminTableStyles.th}>Owner &amp; Contact</th>
              <th style={adminTableStyles.th}>Created</th>
              <th style={adminTableStyles.thRight}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8} style={adminTableStyles.emptyCell}>
                  Loading tenants directory...
                </td>
              </tr>
            ) : studios.length === 0 ? (
              <tr>
                <td colSpan={8} style={adminTableStyles.emptyCell}>
                  No studios found matching the criteria.
                </td>
              </tr>
            ) : (
              displayedStudios.map((s) => (
                <AdminShopTableRow
                  key={s.id}
                  studio={s}
                  onInspect={onInspect}
                  onManageStatus={onManageStatus}
                  onManageSubscription={onManageSubscription}
                  onConfigurePrinters={onConfigurePrinters}
                />
              ))
            )}
          </tbody>
        </table>
      </div>
      <AdminTablePagination
        currentPage={safePage}
        totalPages={totalPages}
        totalItems={studios.length}
        onPageChange={setCurrentPage}
      />
    </section>
  );
}
