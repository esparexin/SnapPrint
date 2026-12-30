'use client';

import React, { useEffect, useState } from 'react';
import { DeletedUserItem } from '@snapprint/contracts';
import { AdminDeletedUsersRow } from './admin-deleted-users-row';
import { AdminSearchInput } from './admin-search-input';
import { AdminTablePagination } from './admin-table-pagination';

export interface AdminDeletedUsersTableProps {
  users: DeletedUserItem[];
  loading: boolean;
  total: number;
  page: number;
  totalPages: number;
  searchTerm: string;
  onSearchInput?: (term: string) => void;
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
  onSearchInput,
  onSearch,
  onPageChange,
}: AdminDeletedUsersTableProps) {
  const [searchInput, setSearchInput] = useState(searchTerm);

  useEffect(() => {
    setSearchInput(searchTerm);
  }, [searchTerm]);

  const handleChange = (val: string) => {
    setSearchInput(val);
    onSearchInput?.(val);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch(searchInput);
  };

  return (
    <section aria-label="Deleted and Closed Accounts" className="admin-card">
      <div className="admin-card-header">
        <div className="admin-card-heading">
          <h2 className="admin-card-title">Deleted &amp; Closed Accounts ({total})</h2>
          <p className="admin-card-subtext">
            Historical registry of deactivated operators and platform staff
          </p>
        </div>
        <form onSubmit={handleSearchSubmit} className="admin-filter-row" noValidate>
          <AdminSearchInput
            id="admin-deleted-search"
            ariaLabel="Search deleted users"
            placeholder="Search email or name..."
            value={searchInput}
            onChange={handleChange}
          />
          <button type="submit" className="admin-btn admin-btn--primary">
            Search
          </button>
        </form>
      </div>

      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th className="admin-th">Account / Contact</th>
              <th className="admin-th">Role</th>
              <th className="admin-th">Scope / Studio</th>
              <th className="admin-th">Status</th>
              <th className="admin-th">Closed At</th>
              <th className="admin-th">Reason</th>
            </tr>
          </thead>
          <tbody>
            {loading && users.length === 0 ? (
              <tr>
                <td colSpan={6} className="admin-empty-cell">
                  Loading deleted accounts...
                </td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={6} className="admin-empty-cell">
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
        itemLabel="accounts"
        onPageChange={onPageChange}
      />
    </section>
  );
}
