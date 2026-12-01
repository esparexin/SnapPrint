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
    <div style={adminTableStyles.card}>
      <div style={adminTableStyles.cardHeader}>
        <div>
          <h2 style={adminTableStyles.cardTitle}>Deleted & Closed Accounts ({total})</h2>
          <p style={adminTableStyles.cardSubtext}>
            Historical registry of deactivated operators and platform staff
          </p>
        </div>
        <form
          onSubmit={handleSearchSubmit}
          style={{ display: 'flex', gap: '8px', alignItems: 'center' }}
        >
          <label
            htmlFor="admin-deleted-search"
            style={{
              position: 'absolute',
              width: '1px',
              height: '1px',
              padding: 0,
              margin: '-1px',
              overflow: 'hidden',
              clip: 'rect(0, 0, 0, 0)',
              border: 0,
            }}
          >
            Search deleted users
          </label>
          <input
            id="admin-deleted-search"
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search email or name..."
            style={adminTableStyles.searchInput}
          />
          <button
            type="submit"
            style={{
              minHeight: '38px',
              padding: '0.45rem 0.85rem',
              backgroundColor: '#0f172a',
              color: '#ffffff',
              border: 'none',
              borderRadius: '0.5rem',
              fontSize: '0.8125rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Search
          </button>
        </form>
      </div>

      <div style={{ overflowX: 'auto' }}>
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
    </div>
  );
}
