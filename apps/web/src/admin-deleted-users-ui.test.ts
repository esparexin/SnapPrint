import { describe, expect, it, vi } from 'vitest';
import React from 'react';
// @ts-expect-error -- @types/react-dom is not installed in @snapprint/web
import { renderToStaticMarkup as untypedRenderToStaticMarkup } from 'react-dom/server';
import { DeletedUserItem } from '@snapprint/contracts';
import { AdminDeletedUsersTable } from '../app/admin/admin-deleted-users-table';
import { AdminPortalHeader } from '../app/admin/admin-portal-header';

const renderToStaticMarkup = untypedRenderToStaticMarkup as (element: React.ReactElement) => string;

describe('Admin Deleted Users Tab & UI', () => {
  const sampleDeletedUser: DeletedUserItem = {
    id: 'usr_del_1',
    email: 'former@studio.com',
    name: 'Former Owner',
    phone: '+919876543210',
    status: 'closed',
    role: 'studio_owner',
    studioId: 'std_1',
    deletedAt: '2026-11-30T10:00:00.000Z',
    deletedBy: 'usr_del_1',
    deletionReason: 'Business relocation',
    createdAt: '2026-01-01T00:00:00.000Z',
  };

  it('includes Deleted Users tab in AdminPortalHeader', () => {
    const html = renderToStaticMarkup(
      React.createElement(AdminPortalHeader, {
        email: 'admin@snapprint.in',
        activeTab: 'deleted_users',
        onSelectTab: vi.fn(),
        onRefresh: vi.fn(),
        onLogout: vi.fn(),
      })
    );

    expect(html).toContain('Deleted Users');
  });

  it('renders deleted users table with search input and formatted row data', () => {
    const html = renderToStaticMarkup(
      React.createElement(AdminDeletedUsersTable, {
        users: [sampleDeletedUser],
        loading: false,
        total: 1,
        page: 1,
        totalPages: 1,
        searchTerm: '',
        onSearch: vi.fn(),
        onPageChange: vi.fn(),
      })
    );

    expect(html).toContain('Deleted &amp; Closed Accounts (1)');
    expect(html).toContain('id="admin-deleted-search"');
    expect(html).toContain('Former Owner');
    expect(html).toContain('former@studio.com');
    expect(html).toContain('Business relocation');
    expect(html).toContain('Closed');
  });
});
