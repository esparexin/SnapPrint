'use client';

import React from 'react';
import { FormAlert } from '../components/form';
import { useAdminDeletedUsers } from '../hooks/use-admin-deleted-users';
import { AdminDeletedUsersTable } from './admin-deleted-users-table';

export function AdminDeletedUsersView() {
  const d = useAdminDeletedUsers();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      <FormAlert variant="error" message={d.error} />
      <AdminDeletedUsersTable
        users={d.users}
        loading={d.loading}
        total={d.total}
        page={d.page}
        totalPages={d.totalPages}
        searchTerm={d.searchTerm}
        onSearchInput={d.handleSearchInput}
        onSearch={d.handleSearch}
        onPageChange={d.handlePageChange}
      />
    </div>
  );
}
