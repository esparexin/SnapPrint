'use client';

import React, { useState } from 'react';
import { DeletedUserItem } from '@snapprint/contracts';
import { AdminDeletedUsersRow } from './admin-deleted-users-row';
import { AdminTablePagination } from './admin-table-pagination';
import { adminTableStyles } from './admin-table-styles';

export interface AdminDeletedUsersTableProps {
  users: DeletedUserItem[];
  loading: boolean;
  total: number;
  page: number;
  totalPages: number;
  searchTerm: string;
  onSearch: (term: string) => void;
  onPageChange: (newPage: number) => void;
}

export function AdminDeletedUsersTable({
  users,
  loading,
  total,
  page,
  totalPages,
  searchTerm,
  onSearch,
  onPageChange,
}: AdminDeletedUsersTableProps) {
  const [searchInput, setSearchInput] = useState(searchTerm);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch(searchInput);
  };

  return (
    <section aria-label="Deleted and Closed Accounts" className="admin-card">
      <div className="admin-card-header">
        <div>
          <h2 className="admin-card-title">Deleted &amp; Closed Accounts ({total})</h2>
          <p className="admin-card-subtext">
            Historical registry of deactivated operators and platform staff
          </p>
        </div>
        <form onSubmit={handleSearchSubmit} className="admin-filter-row" noValidate>
          <label htmlFor="admin-deleted-search" className="sr-only">
            Search deleted users
          </label>
          <input
            id="admin-deleted-search"
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search email or name..."
            className="sp-control sp-control--compact"
            style={{ flex: '1 1 200px', minWidth: '180px' }}
          />
          <button type="submit" className="admin-btn admin-btn--primary">
            Search
          </button>
        </form>
      </div>

      <div className="admin-table-wrap">
        <table style={adminTableStyles.table}>
          <thead style={adminTableStyles.thead}>
            <tr>
              <th style={adminTableStyles.th}>Account / Contact</th>
              <th style={adminTableStyles.th}>Role</th>
              <th style={adminTableStyles.th}>Scope / Studio</th>
              <th style={adminTableStyles.th}>Status</th>
              <th style={adminTableStyles.th}>Closed At</th>
              <th style={adminTableStyles.th}>Reason</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} style={adminTableStyles.emptyCell}>
                  Loading deleted accounts...
                </td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={6} style={adminTableStyles.emptyCell}>
                  No deleted or closed accounts found.
                </td>
              </tr>
            ) : (
              users.map((u) => <AdminDeletedUsersRow key={u.id} user={u} />)
            )}
          </tbody>
        </table>
      </div>

      <AdminTablePagination
        currentPage={page}
        totalPages={totalPages}
        totalItems={total}
        onPageChange={onPageChange}
      />
    </section>
  );
}
