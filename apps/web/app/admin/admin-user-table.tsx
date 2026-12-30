'use client';

import React from 'react';
import {
  PlatformUserCounts,
  PlatformUserItem,
  PlatformUserScopeFilter,
} from '@snapprint/contracts';
import { PlusIcon } from './admin-icons';
import { AdminSearchInput } from './admin-search-input';
import { AdminTablePagination } from './admin-table-pagination';
import { AdminUserFilterTabs } from './admin-user-filter-tabs';
import { AdminUserTableRow } from './admin-user-table-row';

export interface AdminUserTableProps {
  users: PlatformUserItem[];
  counts: PlatformUserCounts;
  scope: PlatformUserScopeFilter;
  searchTerm: string;
  page: number;
  totalPages: number;
  totalUsers: number;
  loading: boolean;
  currentUserId?: string;
  togglingUserId?: string | null;
  onScopeChange: (scope: PlatformUserScopeFilter) => void;
  onSearchChange: (search: string) => void;
  onPageChange: (page: number) => void;
  onOpenCreateAdmin: () => void;
  onToggleStatus: (userId: string, targetStatus: 'active' | 'suspended') => void;
}

export function AdminUserTable({
  users,
  counts,
  scope,
  searchTerm,
  page,
  totalPages,
  totalUsers,
  loading,
  currentUserId,
  togglingUserId,
  onScopeChange,
  onSearchChange,
  onPageChange,
  onOpenCreateAdmin,
  onToggleStatus,
}: AdminUserTableProps) {
  return (
    <section aria-label="Users and RBAC Directory" className="admin-card">
      <div className="admin-card-header">
        <div className="admin-card-heading">
          <h2 className="admin-card-title">Users &amp; RBAC Directory</h2>
          <p className="admin-card-subtext">
            Distinct governance for platform administrators and tenant/studio operators
          </p>
        </div>
        <div className="admin-filter-row" style={{ flexWrap: 'wrap' }}>
          <AdminSearchInput
            ariaLabel="Search users by name or email"
            placeholder="Search name or email..."
            value={searchTerm}
            onChange={onSearchChange}
          />
          <AdminUserFilterTabs counts={counts} filter={scope} onSelect={onScopeChange} />
          <button
            type="button"
            onClick={onOpenCreateAdmin}
            className="admin-btn admin-btn--primary"
          >
            <PlusIcon size={14} />
            <span>Create Platform Admin</span>
          </button>
        </div>
      </div>

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th className="admin-th">User / Email</th>
              <th className="admin-th">Name</th>
              <th className="admin-th">Role</th>
              <th className="admin-th">Context Scope</th>
              <th className="admin-th">Status</th>
              <th className="admin-th">Registered</th>
              <th className="admin-th admin-th--right">Action</th>
            </tr>
          </thead>
          <tbody>
            {loading && users.length === 0 ? (
              <tr>
                <td colSpan={7} className="admin-empty-cell">
                  Loading users directory...
                </td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={7} className="admin-empty-cell">
                  No users found in this category.
                </td>
              </tr>
            ) : (
              users.map((u) => (
                <AdminUserTableRow
                  key={u.id}
                  user={u}
                  currentUserId={currentUserId}
                  isToggling={togglingUserId === u.id}
                  onToggleStatus={onToggleStatus}
                />
              ))
            )}
          </tbody>
        </table>
      </div>
      <AdminTablePagination
        currentPage={page}
        totalPages={totalPages}
        totalItems={totalUsers}
        itemLabel="users"
        onPageChange={onPageChange}
      />
    </section>
  );
}
