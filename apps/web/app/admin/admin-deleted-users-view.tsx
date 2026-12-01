'use client';

import React from 'react';
import { useAdminDeletedUsers } from '../hooks/use-admin-deleted-users';
import { AdminDeletedUsersTable } from './admin-deleted-users-table';
import { adminLayoutStyles } from './admin-layout-styles';

export function AdminDeletedUsersView() {
  const d = useAdminDeletedUsers(20);

  return (
    <div>
      {d.error && <div style={adminLayoutStyles.errorBanner}>{d.error}</div>}
      <AdminDeletedUsersTable
        users={d.users}
        loading={d.loading}
        total={d.total}
        page={d.page}
        totalPages={d.totalPages}
        searchTerm={d.searchTerm}
        onSearch={d.handleSearch}
        onPageChange={d.handlePageChange}
      />
    </div>
  );
}
