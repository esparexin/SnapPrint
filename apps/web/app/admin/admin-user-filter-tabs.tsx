'use client';

import React from 'react';
import { PlatformUserItem } from '@snapprint/contracts';

export type ScopeFilter = 'all' | 'platform_admin' | 'tenant';

const SCOPES: { id: ScopeFilter; label: string }[] = [
  { id: 'all', label: 'All Users' },
  { id: 'platform_admin', label: 'Platform Admins' },
  { id: 'tenant', label: 'Tenant Operators' },
];

export interface AdminUserFilterTabsProps {
  users: PlatformUserItem[];
  filter: ScopeFilter;
  onSelect: (f: ScopeFilter) => void;
}

export function AdminUserFilterTabs({ users, filter, onSelect }: AdminUserFilterTabsProps) {
  const getCount = (id: ScopeFilter) => {
    if (id === 'all') return users.length;
    if (id === 'platform_admin') return users.filter((u) => u.role === 'platform_admin').length;
    return users.filter((u) => u.role !== 'platform_admin').length;
  };

  return (
    <div role="tablist" aria-label="Filter users by role" className="admin-tab-group">
      {SCOPES.map((sc) => {
        const active = filter === sc.id;
        return (
          <button
            key={sc.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(sc.id)}
            className="admin-tab-pill"
          >
            {sc.label} ({getCount(sc.id)})
          </button>
        );
      })}
    </div>
  );
}
