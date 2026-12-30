'use client';

import React from 'react';
import { PlatformStudioItem } from '@snapprint/contracts';
import { AdminSearchInput } from './admin-search-input';
import { AdminShopTableRow } from './admin-shop-table-row';
import { AdminTablePagination } from './admin-table-pagination';

export interface AdminShopTableProps {
  studios: PlatformStudioItem[];
  currentPage: number;
  totalPages: number;
  totalStudios: number;
  onPageChange: (page: number) => void;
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
  currentPage,
  totalPages,
  totalStudios,
  onPageChange,
  onInspect,
  onManageStatus,
  onManageSubscription,
  onConfigurePrinters,
  onFilterChange,
  statusFilter = 'all',
  searchTerm = '',
}: AdminShopTableProps) {
  const onSearch = (val: string) => onFilterChange(statusFilter, val);
  const onStatus = (val: string) => onFilterChange(val, searchTerm);

  return (
    <section aria-label="Tenants Directory" className="admin-card">
      <div className="admin-card-header">
        <div className="admin-card-heading">
          <h2 className="admin-card-title">Tenants Directory</h2>
          <p className="admin-card-subtext">
            Registered print studios, subscriptions, and operational status
          </p>
        </div>
        <div className="admin-filter-row">
          <AdminSearchInput
            ariaLabel="Search studios by name, slug, or owner"
            placeholder="Search by name, slug, or owner..."
            value={searchTerm}
            onChange={onSearch}
          />
          <select
            aria-label="Filter studios by status"
            value={statusFilter}
            onChange={(e) => onStatus(e.target.value)}
            className="sp-control sp-control--compact sp-select admin-filter-select"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="pending_onboarding">Pending Onboarding</option>
            <option value="onboarding">Onboarding</option>
            <option value="pending_review">Pending Review</option>
            <option value="suspended">Suspended</option>
            <option value="closed">Closed</option>
          </select>
        </div>
      </div>

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th scope="col" className="admin-th">
                Studio Name
              </th>
              <th scope="col" className="admin-th">
                Status
              </th>
              <th scope="col" className="admin-th">
                Subscription
              </th>
              <th scope="col" className="admin-th">
                Printers &amp; Payments
              </th>
              <th scope="col" className="admin-th">
                Owner &amp; Contact
              </th>
              <th scope="col" className="admin-th">
                Created
              </th>
              <th scope="col" className="admin-th admin-th--right">
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {loading && studios.length === 0 ? (
              <tr>
                <td colSpan={7} className="admin-empty-cell">
                  Loading tenants directory...
                </td>
              </tr>
            ) : studios.length === 0 ? (
              <tr>
                <td colSpan={7} className="admin-empty-cell">
                  No studios found matching the criteria.
                </td>
              </tr>
            ) : (
              studios.map((s) => (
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
        currentPage={currentPage}
        totalPages={totalPages}
        totalItems={totalStudios}
        itemLabel="studios"
        onPageChange={onPageChange}
      />
    </section>
  );
}
